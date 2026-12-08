/* global JFCustomWidget */
import * as UC from 'https://cdn.jsdelivr.net/npm/@uploadcare/file-uploader@1.37.1/+esm'

const CDN = 'https://cdn.jsdelivr.net/npm/@uploadcare/file-uploader@1.37.1/'
const VERSION = new URL(import.meta.url).searchParams.get('v')
const DEFAULT_CDN = 'https://ucarecdn.com'
const POPOVER_GAP = 8
const MODAL_GAP = 8
// ponytail: English only; the uploader's own messages (failed files, too few files) come localized from uc-form-input
const WAIT_MESSAGE = 'Please wait until all files are uploaded.'
const SOLUTIONS = ['regular', 'inline', 'minimal']
// Locale goes into an import() URL, so only plain language codes like `de` or `pt-BR`
const LOCALE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/

const yes = (value) => value === 'Yes'
const str = (value) => value
const lower = (value) => value.toLowerCase()

// JotForm hides a setting while the one it depends on is off, but keeps sending its old value
const multiple = () => yes(setting('multiple'))
const editor = () => setting('useCloudImageEditor') !== 'No'

// [JotForm setting, uc-config property, parser, applies]; empty settings keep the uploader defaults
const OPTIONS = [
  ['multiple', 'multiple', yes],
  ['multipleMin', 'multipleMin', Number, multiple],
  ['multipleMax', 'multipleMax', Number, multiple],
  ['imagesOnly', 'imgOnly', yes],
  ['accept', 'accept', str],
  ['maxFileSize', 'maxLocalFileSizeBytes', (mb) => Number(mb) * 1024 * 1024],
  ['sourceList', 'sourceList', str],
  ['confirmUpload', 'confirmUpload', yes],
  ['filesViewMode', 'filesViewMode', lower],
  ['gridShowFileNames', 'gridShowFileNames', yes, () => setting('filesViewMode') === 'Grid'],
  ['dynamicButtonViewMode', 'dynamicButtonViewMode', lower],
  ['cameraModes', 'cameraModes', str],
  ['cameraCapture', 'cameraCapture', (value) => ({Front: 'user', Back: 'environment'})[value] || ''],
  ['maxVideoRecordingDuration', 'maxVideoRecordingDuration', Number],
  ['useCloudImageEditor', 'useCloudImageEditor', yes],
  ['cloudImageEditorTabs', 'cloudImageEditorTabs', str, editor],
  ['cloudImageEditorAutoOpen', 'cloudImageEditorAutoOpen', yes, editor],
  ['cropPreset', 'cropPreset', str, editor],
  ['imageShrink', 'imageShrink', str],
  ['cdnCname', 'cdnCname', str],
]

function setting(name) {
  return JFCustomWidget.getWidgetSetting(name) || ''
}

JFCustomWidget.subscribe('ready', (data) => {
  const publicKey = setting('publicKey')
  const locale = LOCALE.test(setting('locale')) ? setting('locale') : 'en'
  const solution = SOLUTIONS.includes(lower(setting('solution'))) ? lower(setting('solution')) : 'regular'
  const theme = lower(setting('theme'))

  // Files of the submission being edited; kept until the uploader reports its own state
  const restored = data && data.value ? data.value.split('\n').filter(Boolean) : []

  let modalOpen = false
  let files = restored
  // Restored values the uploader refused (not a CDN URL of this project); submitted as they were
  const unrestorable = []
  let valid = restored.length > 0
  // Why the field can't be submitted right now (files still uploading or failed); empty when it can
  let error = ''
  const required = JFCustomWidget.isWidgetRequired()
  let blocking = false

  let height = 0
  let menuRoom = 0
  // Unstyled uploader markup is ~1700px tall, so sizing before the stylesheet arrives makes the form jump
  let styled = !publicKey
  // The single place that sizes the frame: the content, plus whatever hangs below it in the top layer (the
  // dynamic button menu, the modal). JotForm clips the frame to its field, so the frame can't overlay the
  // form; the form makes room instead
  const resize = () => {
    if (!styled) return
    const content = document.body.scrollHeight
    const hanging = [...document.querySelectorAll(':popover-open, dialog[open]')].map((el) => el.getBoundingClientRect().bottom)
    const next = Math.ceil(Math.max(content + menuRoom, ...hanging.map((bottom) => bottom + (modalOpen ? MODAL_GAP * 2 : POPOVER_GAP))))

    if (next === height) return
    height = next
    JFCustomWidget.requestFrameResize({height})
  }
  const observer = new ResizeObserver(resize)

  observer.observe(document.body)
  // `toggle` doesn't bubble, hence the capture phase
  document.addEventListener('toggle', (e) => {
    if (e.newState === 'closed') menuRoom = 0
    resize()
  }, true)
  // A menu places itself once, when it opens, and flips over its button if there is no room below. So the
  // room is made on press, before the click opens the menu, and handed over to the open menu's own height
  const makeRoom = (e) => {
    const trigger = e.target.closest && e.target.closest('[popovertarget]')
    const menu = trigger && document.getElementById(trigger.getAttribute('popovertarget'))

    if (!menu || menu.matches(':popover-open')) return
    menu.style.setProperty('display', 'block', 'important')
    menu.style.visibility = 'hidden'
    menuRoom = menu.offsetHeight + parseFloat(getComputedStyle(menu).marginTop) + POPOVER_GAP
    menu.style.removeProperty('display')
    menu.style.removeProperty('visibility')
    resize()
    // The press may not open the menu after all
    setTimeout(() => {
      if (document.querySelector(':popover-open')) return
      menuRoom = 0
      resize()
    }, 600)
  }

  document.addEventListener('pointerdown', makeRoom)
  document.addEventListener('keydown', makeRoom)

  if (!publicKey) {
    document.body.innerHTML = '<p style="margin: 0">Public key is not set. Grab one at '
      + '<a href="https://app.uploadcare.com/" target="_parent">uploadcare.com</a> '
      + 'and set it in the widget settings.</p>'

    return
  }

  if (locale !== 'en') {
    UC.defineLocale(locale, () => import(CDN + 'locales/file-uploader/' + locale + '/+esm').then((m) => m.default))
  }

  const css = document.createElement('link')
  const config = document.createElement('uc-config')
  const uploader = document.createElement('uc-file-uploader-' + solution)
  const ctx = document.createElement('uc-upload-ctx-provider')

  css.rel = 'stylesheet'
  // The layered stylesheet keeps the uploader's rules in `@layer uc`, so the page's own rules win without
  // `!important`. ponytail: browsers without cascade layers get the plain stylesheet and lose the page's
  // cosmetic overrides; they predate the popover API the uploader needs anyway
  css.href = CDN + 'web/uc-file-uploader-' + solution + (window.CSSLayerBlockRule ? '.layered' : '') + '.min.css'
  // On a failed stylesheet load still size the frame, so the uploader stays reachable
  css.onload = css.onerror = () => {
    styled = true
    document.documentElement.classList.add('styled')
    resize()
  }
  document.head.append(css)

  config.setAttribute('ctx-name', 'jotform')
  uploader.setAttribute('ctx-name', 'jotform')
  ctx.setAttribute('ctx-name', 'jotform')

  if (theme === 'light' || theme === 'dark') document.body.classList.add('uc-' + theme)
  // The dynamic button shows the upload progress and the uploaded files; the plain button shows neither
  const dynamic = solution === 'regular' && setting('dynamicButton') !== 'No'

  if (dynamic) uploader.setAttribute('dynamic-button', '')

  Object.assign(config, {
    pubkey: publicKey,
    userAgentIntegration: 'JotForm; File-Uploader-v2/' + VERSION,
    localeName: locale,
    // JotForm clips the frame to the field, so there is no page to cover or dim: the modal opens as a panel
    // under the button, without a backdrop
    modalPresentation: 'inline',
  })
  OPTIONS.forEach(([name, key, parse, applies = () => true]) => {
    const value = setting(name) && parse(setting(name))

    // Empty settings and non-numbers ("5 MB") keep the uploader defaults
    if (setting(name) && applies() && !Number.isNaN(value)) config[key] = value
  })

  // uc-form-input is the uploader's form integration: it keeps inputs with the uploaded URLs and their validity
  const form = document.createElement('form')
  const output = document.createElement('uc-form-input')
  const summary = document.createElement('p')

  form.hidden = true
  output.setAttribute('ctx-name', 'jotform')
  form.append(output)
  summary.className = 'summary'
  document.body.append(config, uploader, ctx, form)
  // The plain button looks the same with and without files, so list the uploaded ones below it
  if (solution === 'regular' && !dynamic) document.body.append(summary)
  UC.defineComponents(UC)

  const api = ctx.getAPI()

  ctx.addEventListener('modal-open', () => {
    modalOpen = true
    // The panel changes height with every activity inside it. ponytail: the dialog opens some frames after
    // this event and nothing announces it, so look for it over the next ~20 frames
    const watch = (frames) => {
      document.querySelectorAll('dialog[open]').forEach((dialog) => observer.observe(dialog))
      resize()
      if (frames) requestAnimationFrame(() => watch(frames - 1))
    }

    watch(20)
  })
  ctx.addEventListener('modal-close', (e) => {
    modalOpen = e.detail.hasActiveModals
    resize()
  })

  const sync = () => {
    const state = api.getOutputCollectionState()
    const busy = state.allEntries.some((entry) => entry.status === 'idle' || entry.status === 'uploading')
    const invalid = state.totalCount > 0 && [...form.elements].find((input) => !input.checkValidity())

    error = busy ? WAIT_MESSAGE : invalid ? invalid.validationMessage : ''
    files = [...new FormData(form).values()].filter(Boolean).concat(unrestorable)
    valid = files.length > 0 && !error
    summary.textContent = state.allEntries.filter((entry) => entry.status === 'success').map((entry) => entry.name).join(', ')

    // JotForm ignores `valid: false` on optional fields, so while files are uploading or failed the field is
    // made required: an empty value then blocks the form like any other required field
    if (!required && blocking !== !!error) {
      blocking = !!error
      blocking ? JFCustomWidget.makeWidgetRequired() : JFCustomWidget.makeWidgetNotRequired()
    }
    if (valid) JFCustomWidget.hideWidgetError()
    // `valid` and `error` end up on the field, so the form shows this message instead of "This field is required"
    JFCustomWidget.sendData({value: error ? '' : files.join('\n'), valid: !error, ...(error && {error: {msg: error}})})
  }

  // uc-form-input renders after the collection changes, so read it once it has updated
  ctx.addEventListener('change', () => Promise.resolve(output.updateComplete).then(() => setTimeout(sync)))

  JFCustomWidget.subscribe('submit', () => {
    JFCustomWidget.sendSubmit({valid, value: error ? '' : files.join('\n'), ...(error && {error: {msg: error}})})
  })

  restore(api, config, restored, unrestorable)
})

// Restores files of the submission being edited
async function restore(api, config, urls, unrestorable) {
  // ponytail: cdnCname is computed from pubkey asynchronously (it hashes the key), and addFileFromCdnUrl
  // rejects per-project *.ucarecd.net URLs until it's ready; poll ~1s, drop once file-uploader awaits it itself.
  for (let i = 0; urls.length && i < 100 && config.cdnCname === DEFAULT_CDN; i++) {
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  urls.forEach((url) => {
    try {
      api.addFileFromCdnUrl(url)
    }
    catch (error) {
      console.error('Cannot restore ' + url, error)
      unrestorable.push(url)
    }
  })
}
