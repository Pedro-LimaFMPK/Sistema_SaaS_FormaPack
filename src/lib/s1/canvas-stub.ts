/**
 * Stub para o pacote nativo `canvas` (dependência opcional do pdfjs-dist em Node).
 * No browser/Worker usamos o canvas nativo, então este módulo apenas evita que o
 * bundler tente empacotar o binário `.node`.
 */
export default {};
