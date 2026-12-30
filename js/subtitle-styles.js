// Estilos prontos de legenda. Cada estilo separa APARÊNCIA (fonte, cores, contorno…) de
// COMPORTAMENTO (modo, animação, palavras por vez…). A posição e o texto nunca são alterados
// (exceto no estilo "Centralizada", cuja essência é a posição).
export const LOOK_KEYS = ['fontFamily', 'fontSize', 'bold', 'uppercase', 'letterSpacing', 'wordSpacing', 'lineHeight',
  'color', 'highlightColor', 'highlightTextColor', 'bgColor', 'bgOpacity', 'boxRadius', 'outline', 'outlineColor', 'shadow', 'shadowColor'];
export const BEHAVIOR_KEYS = ['mode', 'animation', 'animSpeed', 'animIntensity', 'maxWords', 'highlightMode', 'align'];

const BASE_LOOK = {
  fontFamily: 'Inter', fontSize: 28, bold: true, uppercase: false, letterSpacing: 0, wordSpacing: 0, lineHeight: 1.25,
  color: '#FFFFFF', highlightColor: '#FFE600', highlightTextColor: '#111111', bgColor: '#000000', bgOpacity: 0,
  boxRadius: 6, outline: 0, outlineColor: '#000000', shadow: 0, shadowColor: '#000000'
};
const BASE_BEHAVIOR = { mode: 'phrase', animation: 'none', animSpeed: 180, animIntensity: 60, maxWords: 0, highlightMode: 'color', align: 'center' };

const def = (id, name, desc, look, behavior, position = null) => ({
  id, name, desc,
  look: { ...BASE_LOOK, ...look },
  behavior: { ...BASE_BEHAVIOR, ...behavior },
  position
});

export const STYLE_TEMPLATES = [
  def('tiktok', 'TikTok / Karaokê', 'Destaca cada palavra no instante em que é falada',
    { fontFamily: 'Montserrat', fontSize: 44, uppercase: true, outline: 7, shadow: 6, lineHeight: 1.15, highlightColor: '#FFE600' },
    { mode: 'karaoke', animation: 'pop', animSpeed: 160, animIntensity: 55, maxWords: 3 }),
  def('dynamic', 'Dinâmica', 'Palavras surgindo uma a uma, com animação',
    { fontFamily: 'Montserrat', fontSize: 40, outline: 6, shadow: 4, highlightColor: '#00E5CC' },
    { mode: 'progressive', animation: 'pop', animSpeed: 200, animIntensity: 70, maxWords: 5 }),
  def('classic', 'Clássica', 'Frase completa na parte inferior',
    { fontSize: 28, bgOpacity: 65 },
    {}),
  def('minimal', 'Minimalista', 'Texto simples, limpo e discreto',
    { fontSize: 26, bold: false, shadow: 8, color: '#FFFFFF' },
    { animation: 'fade', animSpeed: 220, animIntensity: 40 }),
  def('highlight', 'Destaque', 'Palavra falada em caixa colorida, em negrito',
    { fontFamily: 'Montserrat', fontSize: 42, uppercase: true, outline: 6, shadow: 5, highlightColor: '#FFE600', highlightTextColor: '#111111', boxRadius: 10 },
    { mode: 'karaoke', animation: 'pop', animSpeed: 150, animIntensity: 50, maxWords: 4, highlightMode: 'box' }),
  def('box', 'Caixa de texto', 'Fundo sólido arredondado atrás da frase',
    { fontSize: 30, bgColor: '#111827', bgOpacity: 92, boxRadius: 14 },
    { animation: 'slide', animSpeed: 200, animIntensity: 40 }),
  def('outlined', 'Contornada', 'Contorno forte para ler sobre qualquer fundo',
    { fontFamily: 'Montserrat', fontSize: 38, outline: 9 },
    {}),
  def('oneword', 'Palavra por palavra', 'Uma palavra de cada vez, sincronizada com a fala',
    { fontFamily: 'Montserrat', fontSize: 76, uppercase: true, outline: 10, shadow: 4 },
    { mode: 'word', animation: 'pop', animSpeed: 140, animIntensity: 70, maxWords: 1 }),
  def('centered', 'Centralizada', 'Frases no centro da imagem',
    { fontFamily: 'Playfair Display', fontSize: 40, shadow: 10 },
    { animation: 'fade', animSpeed: 260, animIntensity: 40 },
    { posX: 50, posY: 50, vAlign: 'center' }),
  def('reels', 'Shorts / Reels', 'Tipografia marcante e movimento sutil',
    { fontFamily: 'Montserrat', fontSize: 46, uppercase: true, outline: 6, shadow: 8, letterSpacing: 1, highlightColor: '#00E5CC' },
    { mode: 'karaoke', animation: 'slide', animSpeed: 170, animIntensity: 40, maxWords: 3 })
];

export const getTemplate = id => STYLE_TEMPLATES.find(t => t.id === id);

// Aplica o estilo em `style`. keepLook=true troca só o comportamento (mantém fonte e cores atuais).
export function applyTemplateTo(style, tpl, { keepLook = false } = {}) {
  if (!keepLook) Object.assign(style, tpl.look);
  Object.assign(style, tpl.behavior);
  if (tpl.position) Object.assign(style, tpl.position);
  return style;
}
