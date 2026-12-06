// Plataforma do aparelho, pra adaptar textos do tutorial e avisos que são
// diferentes no Android (sem a pílula "◀ RunBeat" do iPhone, sem pedido de
// permissão de movimento, sem modo silencioso que cala o marca-passo).
export const IS_ANDROID = /Android/i.test(navigator.userAgent);

if (IS_ANDROID) document.documentElement.classList.add("is-android");
