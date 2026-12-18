import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { conferirChave } from '@/lib/s2/chave-api'

/**
 * Endpoint da automação de Notas Fiscais.
 * Recebe o PDF/XML em base64, guarda no bucket privado `notas-fiscais`
 * e cria (ou atualiza) a solicitação de entrega correspondente.
 * Protegido pelo cabeçalho `x-api-token` (APPS_SCRIPT_API_TOKEN, obrigatória,
 * comparada em tempo constante). Porte de S2 src/routes/api/public/notas-fiscais.ts.
 * A tabela `delivery_requests` é da Logística (frente E): ver docs/porte/financeiro.md.
 */
const fileSchema = z.object({
  filename: z.string().min(1),
  content_base64: z.string().min(1),
})

const bodySchema = z.object({
  numero_nf: z.string().min(1),
  cliente_nome: z.string().min(1),
  order_code: z.string().nullish(),
  /** Aliases aceitos do robô. */
  numero_pedido: z.string().nullish(),
  pedido: z.string().nullish(),
  city: z.string().nullish(),
  cidade: z.string().nullish(),
  state: z.string().nullish(),
  uf: z.string().nullish(),
  address: z.string().nullish(),
  endereco: z.string().nullish(),
  contact: z.string().nullish(),
  phone: z.string().nullish(),
  volumes: z.number().int().nullish(),
  delivery_date: z.string().nullish(),
  data_emissao: z.string().nullish(),
  data_recebimento: z.string().nullish(),
  issue_date: z.string().nullish(),
  status: z.string().nullish(),
  origem: z.string().nullish(),
  notes: z.string().nullish(),
  pdf_url: z.string().nullish(),
  xml_url: z.string().nullish(),
  pdf: fileSchema.nullish(),
  xml: fileSchema.nullish(),
  /** Novos aliases enviados pelo robô: conteúdo puro em base64. */
  pdf_base64: z.string().nullish(),
  xml_base64: z.string().nullish(),
  pdf_filename: z.string().nullish(),
  xml_filename: z.string().nullish(),

})

/** Normaliza datas ISO, ISO com hora ou dd/mm/aaaa para YYYY-MM-DD. */
function toDateOnly(value: string | null | undefined): string | null {
  if (!value) return null
  const v = value.trim()
  const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
  if (br) return `${br[3]}-${br[2]}-${br[1]}`
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString().slice(0, 10)
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function decodeBase64(value: string) {
  const clean = value.includes(',') ? value.slice(value.indexOf(',') + 1) : value
  const binary = atob(clean)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export const Route = createFileRoute('/api/public/notas-fiscais')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const chave = await conferirChave(request.headers.get('x-api-token'), 'APPS_SCRIPT_API_TOKEN')
        if (chave === 'sem-configuracao') {
          console.error('[notas-fiscais] APPS_SCRIPT_API_TOKEN não configurada no servidor')
          return json({ ok: false, error: 'Integração não configurada no servidor' }, 503)
        }
        if (chave !== 'ok') {
          return json({ ok: false, error: 'Token inválido' }, 401)
        }

        let raw: unknown
        try {
          raw = await request.json()
        } catch {
          return json({ ok: false, error: 'JSON inválido' }, 400)
        }

        const parsed = bodySchema.safeParse(raw)
        if (!parsed.success) {
          return json({ ok: false, error: 'Dados inválidos', details: parsed.error.issues }, 400)
        }
        const nf = parsed.data

        const { supabaseAdmin } = await import('@/lib/supabase/admin.server')

        const upload = async (
          file: { filename: string; content_base64: string },
          kind: 'pdf' | 'xml',
        ) => {
          const safe = file.filename.replace(/[^\w.\-]/g, '_')
          const path = `${nf.numero_nf}/${Date.now()}-${safe}`
          const { error } = await supabaseAdmin.storage
            .from('notas-fiscais')
            .upload(path, decodeBase64(file.content_base64), {
              contentType: kind === 'pdf' ? 'application/pdf' : 'application/xml',
              upsert: true,
            })
          if (error) throw new Error(error.message)
          return path
        }

        const pdfFile =
          nf.pdf ??
          (nf.pdf_base64
            ? {
                filename: nf.pdf_filename || `${nf.numero_nf}.pdf`,
                content_base64: nf.pdf_base64,
              }
            : null)
        const xmlFile =
          nf.xml ??
          (nf.xml_base64
            ? {
                filename: nf.xml_filename || `${nf.numero_nf}.xml`,
                content_base64: nf.xml_base64,
              }
            : null)

        // Verifica se a nota já existe antes de qualquer upload, para preservar
        // links de arquivos e status quando o robô não os reenviar.
        const existing = await supabaseAdmin
          .from('delivery_requests')
          .select('id, pdf_url, xml_url, status')
          .eq('invoice_number', nf.numero_nf)
          .limit(1)
          .maybeSingle()

        let pdfPath = nf.pdf_url ?? null
        let xmlPath = nf.xml_url ?? null
        try {
          // Sobrescre os arquivos apenas quando o robô enviar novos.
          if (pdfFile) pdfPath = await upload(pdfFile, 'pdf')
          if (xmlFile) xmlPath = await upload(xmlFile, 'xml')
        } catch (e) {
          console.error('[notas-fiscais] upload error', e)
          return json({ ok: false, error: 'Falha ao guardar o arquivo da nota' }, 500)
        }

        const emissao =
          toDateOnly(nf.data_emissao) ??
          toDateOnly(nf.issue_date) ??
          toDateOnly(nf.data_recebimento)

        const data = toDateOnly(nf.delivery_date) ?? emissao

        // UPSERT: sempre atualiza todos os campos enviados. Quando o robô não
        // reenviar arquivo ou status, preserva o valor já existente no banco.
        const row = {
          client_name: nf.cliente_nome,
          invoice_number: nf.numero_nf,
          order_code: nf.order_code || nf.numero_pedido || nf.pedido || nf.numero_nf,
          city: nf.city || nf.cidade || null,
          state: nf.state || nf.uf || null,
          address: nf.address || nf.endereco || null,
          contact: nf.contact ?? null,
          phone: nf.phone ?? null,
          volumes: nf.volumes ?? null,
          emission_date: emissao,
          delivery_date: data,
          pcp_date: data,
          notes: nf.notes ?? null,
          origem: nf.origem ?? 'robo',
          // Links de arquivos: usa o novo upload se houver; senão preserva o existente.
          pdf_url: pdfFile ? pdfPath : (pdfPath ?? existing.data?.pdf_url ?? null),
          xml_url: xmlFile ? xmlPath : (xmlPath ?? existing.data?.xml_url ?? null),
          // Status: se o robô enviar um status explícito, força; senão preserva o
          // status atual da entrega (não reseta andamento como "Em Rota"/"NF Assinada").
          status: nf.status ?? existing.data?.status ?? 'Liberado para Logistica',
        }

        const result = existing.data?.id
          ? await supabaseAdmin
              .from('delivery_requests')
              .update(row)
              .eq('id', existing.data.id)
              .select('id, client_name, invoice_number, pdf_url, xml_url')
              .maybeSingle()
          : await supabaseAdmin
              .from('delivery_requests')
              .insert(row)
              .select('id, client_name, invoice_number, pdf_url, xml_url')
              .maybeSingle()

        if (result.error) {
          console.error('[notas-fiscais] insert error', result.error.message)
          return json({ ok: false, error: 'Falha ao gravar a entrega' }, 500)
        }

        return json({ ok: true, updated: !!existing.data?.id, record: result.data })
      },
    },
  },
})
