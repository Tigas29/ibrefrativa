// Rastreio do clique do Google Ads (02/dez/2026) — só rastreio, sem efeito visual.
//
// O WhatsApp não carrega a URL, então o robô do IBR nunca via o gclid. Aqui a página guarda o clique, e no clique de qualquer
// botão de WhatsApp manda o gclid/gbraid/wbraid ao robô junto com um código curto, que vai no fim da mensagem pronta:
//   "… cirurgia refrativa. (cód. 4K7Q)"
// O robô casa o código com o paciente e devolve ao Google quem conversou e quem marcou. Sem gclid/gbraid/wbraid: nada acontece.
// As conversões atuais do GTM (dataLayer `whatsapp_click`) continuam como estão.

const ENDPOINT = 'https://sdr.ibrefrativa.com.br/g/clique'
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // sem 0, O, 1, I
const CHAVE = 'ibr_gads'
const CHAVE_REF = 'ibr_gads_ref'
const VALE_MS = 3 * 24 * 3600 * 1000 // o clique guardado vale por 3 dias
const IDS = ['gclid', 'gbraid', 'wbraid']

const ler = (store, chave) => {
  try { return JSON.parse(window[store].getItem(chave) || 'null') } catch { return null }
}
const gravar = (store, chave, valor) => {
  try { window[store].setItem(chave, JSON.stringify(valor)) } catch { /* modo privado: segue sem guardar */ }
}

// Chamar ao abrir a página: guarda o clique quando a URL traz gclid/gbraid/wbraid.
export function guardaCliqueGoogle(params) {
  const achou = {}
  for (const k of IDS) {
    const v = params.get(k)
    if (v && /^[A-Za-z0-9_-]{10,512}$/.test(v)) achou[k] = v
  }
  if (!Object.keys(achou).length) return
  gravar('localStorage', CHAVE, { ...achou, ts: Date.now() })
}

function cliqueValido() {
  const c = ler('localStorage', CHAVE)
  if (!c || !c.ts || Date.now() - c.ts > VALE_MS) return null
  return IDS.some((k) => c[k]) ? c : null
}

function novoCodigo() {
  const b = new Uint8Array(4)
  if (window.crypto?.getRandomValues) window.crypto.getRandomValues(b)
  else for (let i = 0; i < 4; i++) b[i] = Math.floor(Math.random() * 256)
  return Array.from(b, (n) => ALFABETO[n % ALFABETO.length]).join('')
}

function manda(corpo) {
  const texto = JSON.stringify(corpo)
  try {
    // text/plain = requisição simples, sem preflight, e o navegador termina o envio mesmo com a aba indo para o WhatsApp
    if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([texto], { type: 'text/plain;charset=UTF-8' }))) return
  } catch { /* cai no fetch */ }
  try { fetch(ENDPOINT, { method: 'POST', body: texto, keepalive: true, mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=UTF-8' } }) } catch { /* sem rastreio, a conversa segue */ }
}

// Chamar no clique do botão de WhatsApp. Devolve o código (ou null se a visita não veio de anúncio do Google).
export function registraCliqueGoogle() {
  try {
    const c = cliqueValido()
    if (!c) return null
    const chave = IDS.map((k) => c[k] || '').join('|')
    let r = ler('sessionStorage', CHAVE_REF)
    if (!r || r.chave !== chave) {
      r = { chave, ref: novoCodigo() }
      gravar('sessionStorage', CHAVE_REF, r)
    }
    const corpo = { ref: r.ref, url: String(window.location.href).slice(0, 400), ts: Date.now() }
    for (const k of IDS) if (c[k]) corpo[k] = c[k]
    manda(corpo)
    return r.ref
  } catch {
    return null
  }
}
