import type { ReactElement } from "react";
import type { ModelId } from "@/lib/s1/pricing";

/** Porte de S1 ModelIcon: desenho de linha de cada modelo de embalagem (currentColor). */
const g = (children: ReactElement | ReactElement[]) => (
  <g
    fill="none"
    stroke="currentColor"
    strokeWidth={1.4}
    strokeLinejoin="round"
    strokeLinecap="round"
  >
    {children}
  </g>
);

const Box = g([
  <path key="a" d="M14 22 L32 14 L50 22 L50 46 L32 54 L14 46 Z" />,
  <path key="b" d="M14 22 L32 30 L50 22" />,
  <path key="c" d="M32 30 L32 54" />,
]);
const Rigida = g([
  <path key="a" d="M14 30 L32 22 L50 30 L50 50 L32 58 L14 50 Z" />,
  <path key="b" d="M14 30 L32 38 L50 30" />,
  <path key="c" d="M12 18 L32 10 L52 18 L52 24 L32 32 L12 24 Z" />,
]);
const Magnet = g([
  <path key="a" d="M14 28 L32 20 L50 28 L50 48 L32 56 L14 48 Z" />,
  <path key="b" d="M14 28 L32 36 L50 28" />,
  <path key="c" d="M22 14 L22 22 M42 14 L42 22 M22 14 L42 14" />,
  <circle key="d" cx="22" cy="22" r="1.4" fill="currentColor" stroke="none" />,
  <circle key="e" cx="42" cy="22" r="1.4" fill="currentColor" stroke="none" />,
]);
const Drawer = g([
  <path key="a" d="M10 22 L32 14 L54 22 L54 42 L32 50 L10 42 Z" />,
  <path key="b" d="M10 22 L32 30 L54 22" />,
  <path key="c" d="M22 44 L22 56 L42 56 L42 44" />,
  <path key="d" d="M30 50 L34 50" />,
]);
const TuckTop = g([
  <path key="a" d="M14 26 L32 18 L50 26 L50 48 L32 56 L14 48 Z" />,
  <path key="b" d="M14 26 L32 34 L50 26" />,
  <path key="c" d="M22 22 L32 14 L42 22" />,
]);
const Cradle = g([
  <path key="a" d="M14 22 L32 14 L50 22 L50 46 L32 54 L14 46 Z" />,
  <path key="b" d="M14 22 L32 30 L50 22" />,
  <path key="c" d="M22 36 L32 32 L42 36 L42 44 L32 48 L22 44 Z" opacity=".7" />,
]);
const Display = g([
  <path key="a" d="M14 22 L32 14 L50 22 L50 46 L32 54 L14 46 Z" />,
  <path key="b" d="M14 22 L32 30 L50 22 M32 30 L32 54" />,
  <path key="c" d="M20 30 L28 33 L28 44 L20 41 Z" opacity=".75" />,
  <path key="d" d="M32 14 L32 6 M24 9 L32 6 L40 9" opacity=".7" />,
]);
const Click = g([
  <path key="a" d="M14 26 L32 18 L50 26 L50 48 L32 56 L14 48 Z" />,
  <path key="b" d="M14 26 L32 34 L50 26" />,
  <path key="c" d="M26 14 L26 20 L32 18 L38 20 L38 14" />,
  <circle key="d" cx="32" cy="16" r="1.2" fill="currentColor" stroke="none" />,
]);
const Sealed = g([
  <path key="a" d="M14 26 L32 18 L50 26 L50 48 L32 56 L14 48 Z" />,
  <path key="b" d="M14 26 L32 34 L50 26" />,
  <path key="c" d="M18 22 L32 14 L46 22" />,
  <path key="d" d="M20 20 L44 20" strokeDasharray="2 2" opacity=".8" />,
]);
const Hex = g([
  <path key="a" d="M22 14 L42 14 L52 32 L42 50 L22 50 L12 32 Z" />,
  <path key="b" d="M22 14 L32 32 L42 14 M12 32 L32 32 L52 32 M22 50 L32 32 L42 50" opacity=".5" />,
]);
const Star = g(
  <path d="M32 10 L37 26 L54 26 L40 36 L46 52 L32 42 L18 52 L24 36 L10 26 L27 26 Z" />,
);
const Bag = g([
  <path key="a" d="M16 22 L16 56 L48 56 L48 22 Z" />,
  <path key="b" d="M22 22 Q22 14 32 14 Q42 14 42 22" />,
  <path key="c" d="M16 28 L48 28" opacity=".4" />,
]);
const Tag = g([
  <path key="a" d="M14 18 L36 14 L52 30 L36 52 L14 38 Z" />,
  <circle key="b" cx="22" cy="26" r="3" />,
]);
const Cartela = g([
  <path key="a" d="M14 12 L50 12 L50 52 L14 52 Z" />,
  <path key="b" d="M14 24 L50 24" />,
  <circle key="c" cx="32" cy="38" r="6" />,
]);
const Envelope = g([
  <path key="a" d="M10 20 L54 20 L54 48 L10 48 Z" />,
  <path key="b" d="M10 20 L32 36 L54 20" />,
]);
const Flyer = g([
  <path key="a" d="M16 10 L48 10 L48 54 L16 54 Z" />,
  <path key="b" d="M22 20 L42 20 M22 28 L42 28 M22 36 L36 36" opacity=".6" />,
]);

const DESENHOS: Record<ModelId, ReactElement> = {
  "rigida-tampa-base": Rigida,
  "rigida-estojo-ima": Magnet,
  "rigida-luva-gaveta": Drawer,
  "rigida-outros-especiais": Star,
  "cartucho-simples": Box,
  "cartucho-tampa-acoplada": TuckTop,
  "cartucho-tampa-base": Rigida,
  "cartucho-luva-gaveta": Drawer,
  "cartucho-com-berco": Cradle,
  "cartucho-display": Display,
  "cartucho-fundo-semi-automatico": TuckTop,
  "cartucho-fundo-automatico": Box,
  "food-click": Click,
  "food-selavel": Sealed,
  "food-tampa-acoplada": TuckTop,
  "food-luva-gaveta": Drawer,
  "food-hexagonal": Hex,
  "food-especiais": Star,
  "sacola-padrao": Bag,
  "outros-tags": Tag,
  "outros-cartelas": Cartela,
  "outros-envelope": Envelope,
  "outros-flyer": Flyer,
};

export function ModelIcon({ id, className }: { id: ModelId; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {DESENHOS[id] ?? Box}
    </svg>
  );
}
