// The form-page side of JotFormCustomWidget.min.js: the iframe gets ?qid&ref, the form posts `ready` with the
// widget settings and the previous value, then `submit` on submit. The widget answers with `size`, `data`,
// `submit`, `errors` and friends. Message shapes are taken from https://js.jotform.com/JotFormCustomWidget.min.js.
export function mountWidget({widgetUrl, settings = {}, value = '', container = document.body, qid = '1'}) {
  const origin = new URL(widgetUrl).origin
  const frame = document.createElement('iframe')
  const messages = []
  const listeners = []
  let pendingSubmit = null

  const post = (message) => frame.contentWindow.postMessage(JSON.stringify(message), origin)
  const onMessage = (e) => {
    if (e.source !== frame.contentWindow || typeof e.data !== 'string' || e.data.includes('/*framebus*/')) return
    const message = JSON.parse(e.data)

    messages.push(message)
    if (message.type === 'size' && message.height) frame.style.height = message.height + 'px'
    if (message.type === 'submit' && pendingSubmit) {
      pendingSubmit(message)
      pendingSubmit = null
    }
    listeners.forEach((fn) => fn(message))
  }

  window.addEventListener('message', onMessage)
  frame.title = 'JotForm widget'
  frame.style.cssText = 'display: block; width: 100%; height: 60px; border: 0'
  frame.addEventListener('load', () => post({
    type: 'ready',
    qid,
    formID: '1',
    value,
    origin: location.origin,
    settings: encodeURIComponent(JSON.stringify(Object.entries(settings).map(([name, val]) => ({name, value: String(val)})))),
  }), {once: true})
  frame.src = widgetUrl + (widgetUrl.includes('?') ? '&' : '?') + 'qid=' + qid + '&ref=' + encodeURIComponent(location.origin)
  container.append(frame)

  return {
    frame,
    messages,
    /** Resolves with the first `size` message, i.e. once the widget has rendered */
    rendered: new Promise((resolve) => {
      listeners.push((message) => message.type === 'size' && resolve(message))
    }),
    onMessage: (fn) => listeners.push(fn),
    last: (type) => messages.filter((message) => message.type === type).pop(),
    /** Emulates pressing the form Submit button; resolves with the widget `submit` reply */
    submit: () => new Promise((resolve) => {
      pendingSubmit = resolve
      post({type: 'submit', qid})
    }),
    destroy: () => {
      window.removeEventListener('message', onMessage)
      frame.remove()
    },
  }
}
