import {afterEach, beforeEach, describe, expect, inject, it} from 'vitest'
import {commands, page} from 'vitest/browser'
import {mountWidget} from './stand/jotform.js'

const PNG = {name: 'photo.png', mimeType: 'image/png', base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='}
const TXT = {name: 'notes.txt', mimeType: 'text/plain', base64: btoa('hello')}
const UUID = '1bac376c-aa7e-4356-861b-dd2657b5bfd2'
const CDN_URL = /^https:\/\/[^/]+\/[0-9a-f-]{36}\/$/

let widget

async function mount(settings, value) {
  widget = mountWidget({widgetUrl: inject('widgetUrl'), settings: {publicKey: 'demopublickey', ...settings}, value})
  await widget.rendered
  // Unstyled uploader markup is much taller, so sizes measured before the stylesheet loads are transient
  await expect.poll(() => inWidget(() => !document.querySelector('uc-config') || !!document.querySelector('link[rel=stylesheet]').sheet)).toBe(true)

  return widget
}

const frame = () => page.frameLocator(page.elementLocator(widget.frame))
// expect.element can't see into the cross-origin widget frame, so read its text through a browser command
const widgetText = () => inWidget(() => document.body.innerText)
const inWidget = (fn, arg) => commands.widgetEval(fn.toString(), arg)
const lastValue = () => widget.last('data')?.value

beforeEach(() => commands.mockUploadApi())
afterEach(() => widget?.destroy())

describe('rendering', () => {
  it('renders the regular uploader by default and fits the frame to it', async () => {
    await mount()

    await expect.poll(widgetText).toContain('Upload files')
    expect(await inWidget(() => ({
      tag: document.querySelector('[ctx-name]:not(uc-config):not(uc-upload-ctx-provider)').localName,
      css: document.querySelector('link[rel=stylesheet]').href,
    }))).toEqual({
      tag: 'uc-file-uploader-regular',
      css: expect.stringMatching(/\/web\/uc-file-uploader-regular\.layered\.min\.css$/),
    })
    await expect.poll(() => widget.last('size').height).toBeLessThan(100)
    expect(widget.frame.style.height).toBe(widget.last('size').height + 'px')
  })

  it.each([
    ['Inline', 'uc-file-uploader-inline', 'Drop files here'],
    ['Minimal', 'uc-file-uploader-minimal', 'Choose files'],
  ])('renders the %s layout', async (solution, tag, text) => {
    await mount({solution})

    await expect.poll(widgetText).toContain(text)
    expect(await inWidget(() => [...document.querySelectorAll('[ctx-name]')].map((el) => el.localName))).toContain(tag)
  })

  it('uses the dynamic button unless it is switched off, and lists uploaded files under the plain button', async () => {
    await mount()
    expect(await inWidget(() => document.querySelector('uc-file-uploader-regular').hasAttribute('dynamic-button'))).toBe(true)
    widget.destroy()

    await mount({dynamicButton: 'No'})
    expect(await inWidget(() => document.querySelector('uc-file-uploader-regular').hasAttribute('dynamic-button'))).toBe(false)
    await inWidget(() => document.querySelector('uc-upload-ctx-provider').getAPI().initFlow())
    await commands.chooseFiles('From device', [PNG])
    await expect.poll(() => inWidget(() => document.querySelector('.summary').textContent)).toBe('photo.png')
  })

  it('enables the dynamic button for the regular layout only', async () => {
    await mount({solution: 'Regular', dynamicButton: 'Yes'})
    expect(await inWidget(() => document.querySelector('uc-file-uploader-regular').hasAttribute('dynamic-button'))).toBe(true)
    widget.destroy()

    await mount({solution: 'Inline', dynamicButton: 'Yes'})
    expect(await inWidget(() => !!document.querySelector('[dynamic-button]'))).toBe(false)
  })

  it('applies the theme', async () => {
    await mount({theme: 'Dark'})

    expect(await inWidget(() => document.body.className)).toBe('uc-dark')
  })

  it('loads the locale', async () => {
    await mount({locale: 'de'})

    await expect.poll(widgetText).toContain('Dateien hochladen')
  })

  it('asks for a public key when it is missing', async () => {
    await mount({publicKey: ''})

    await expect.poll(widgetText).toContain('Public key is not set.')
  })
})

describe('settings', () => {
  it('maps JotForm settings onto uc-config', async () => {
    await mount({
      multiple: 'Yes', multipleMin: '2', multipleMax: '5', imagesOnly: 'Yes', maxFileSize: '5',
      sourceList: 'local, url', filesViewMode: 'Grid', dynamicButtonViewMode: 'Toolbar', cameraCapture: 'Back',
      useCloudImageEditor: 'No', cdnCname: 'https://cdn.example.com',
    })

    expect(await inWidget(() => {
      const c = document.querySelector('uc-config')

      return {
        multiple: c.multiple, multipleMin: c.multipleMin, multipleMax: c.multipleMax, imgOnly: c.imgOnly,
        maxLocalFileSizeBytes: c.maxLocalFileSizeBytes, sourceList: c.sourceList, filesViewMode: c.filesViewMode,
        dynamicButtonViewMode: c.dynamicButtonViewMode, cameraCapture: c.cameraCapture,
        useCloudImageEditor: c.useCloudImageEditor, cdnCname: c.cdnCname,
        userAgentIntegration: c.userAgentIntegration,
      }
    })).toEqual({
      multiple: true, multipleMin: 2, multipleMax: 5, imgOnly: true, maxLocalFileSizeBytes: 5 * 1024 * 1024,
      sourceList: 'local, url', filesViewMode: 'grid', dynamicButtonViewMode: 'toolbar', cameraCapture: 'environment',
      useCloudImageEditor: false, cdnCname: 'https://cdn.example.com',
      userAgentIntegration: expect.stringMatching(/^JotForm; File-Uploader-v2\//),
    })
  })

  it('keeps uploader defaults for empty settings', async () => {
    await mount({multipleMax: '', accept: ''})

    expect(await inWidget(() => {
      const c = document.querySelector('uc-config')

      return {multipleMax: c.multipleMax, accept: c.accept}
    })).toEqual({multipleMax: Number.MAX_SAFE_INTEGER, accept: ''})
  })
})

describe('settings edge cases', () => {
  it('ignores settings whose parent setting is off, as JotForm keeps sending their old values', async () => {
    await mount({multiple: 'No', multipleMin: '2', multipleMax: '3', filesViewMode: 'List', gridShowFileNames: 'Yes', useCloudImageEditor: 'No', cloudImageEditorAutoOpen: 'Yes', cropPreset: '1:1'})

    expect(await inWidget(() => {
      const c = document.querySelector('uc-config')

      return [c.multipleMin, c.multipleMax, c.gridShowFileNames, c.cloudImageEditorAutoOpen, c.cropPreset]
    })).toEqual([0, Number.MAX_SAFE_INTEGER, false, false, ''])
  })

  const config = (keys) => inWidget((names) => Object.fromEntries(names.map((name) => [name, document.querySelector('uc-config')[name]])), keys)

  it('falls back to English for locales that are not plain language codes', async () => {
    await mount({locale: '../../../../../npm/evil-pkg@1.0.0'})

    expect(await config(['localeName'])).toEqual({localeName: 'en'})
    await expect.poll(widgetText).toContain('Upload files')
  })

  it('falls back to the regular layout for an unknown layout', async () => {
    await mount({solution: 'Fancy'})

    expect(await inWidget(() => !!document.querySelector('uc-file-uploader-regular'))).toBe(true)
  })

  it.each([['Light', 'uc-light'], ['Auto', ''], ['Purple', '']])('maps theme %s to body class "%s"', async (theme, className) => {
    await mount({theme})

    expect(await inWidget(() => document.body.className)).toBe(className)
  })

  it('keeps uploader defaults for settings that are not numbers', async () => {
    await mount({multipleMax: '5 files', maxFileSize: 'big', maxVideoRecordingDuration: 'abc'})

    expect(await config(['multipleMax', 'maxLocalFileSizeBytes', 'maxVideoRecordingDuration'])).toEqual({
      multipleMax: Number.MAX_SAFE_INTEGER, maxLocalFileSizeBytes: 0, maxVideoRecordingDuration: null,
    })
  })

  it('documents every setting the widget reads in the README', async () => {
    await mount()
    const {code, readme} = await inWidget(async () => ({
      code: await (await fetch('/widget-v2/index.js')).text(),
      readme: await (await fetch('/README.md')).text(),
    }))
    const read = new Set([...code.matchAll(/setting\('(\w+)'\)|^\s+\['(\w+)', '\w+'/gm)].map((m) => m[1] || m[2]))
    const documented = new Set([...readme.matchAll(/^\| `(\w+)`(?:, `(\w+)`)? \|/gm)].flatMap((m) => [m[1], m[2]]).filter(Boolean))

    expect(read.size).toBeGreaterThan(20)
    expect([...read].sort()).toEqual([...documented].sort())
  })
})

describe('submission', () => {
  it('sends the CDN URL of an uploaded file and submits it', async () => {
    await mount({solution: 'Inline'})
    await commands.chooseFiles('From device', [PNG])

    await expect.poll(lastValue).toMatch(CDN_URL)
    expect(await widget.submit()).toMatchObject({type: 'submit', valid: true, value: lastValue()})
  })

  it('submits one URL per line for multiple files', async () => {
    await mount({solution: 'Inline', multiple: 'Yes'})
    await commands.chooseFiles('From device', [PNG, {...PNG, name: 'second.png'}])

    await expect.poll(() => lastValue()?.split('\n').length).toBe(2)
    const {valid, value} = await widget.submit()

    expect(valid).toBe(true)
    value.split('\n').forEach((url) => expect(url).toMatch(CDN_URL))
  })

  it('is invalid without files', async () => {
    await mount()

    expect(await widget.submit()).toMatchObject({valid: false, value: ''})
  })

  it('is invalid while a file is still uploading', async () => {
    await commands.mockUploadApi({delay: 5000})
    await mount({solution: 'Inline'})
    await commands.chooseFiles('From device', [PNG])

    await expect.poll(() => inWidget(() => document.querySelector('uc-upload-ctx-provider').getAPI().getOutputCollectionState().isUploading)).toBe(true)
    // JotForm ignores `valid: false` on optional fields, so the widget makes the field required meanwhile
    await expect.poll(() => widget.last('required')?.action).toBe('set')
    expect(await widget.submit()).toMatchObject({valid: false, value: '', error: {msg: 'Please wait until all files are uploaded.'}})

    await expect.poll(lastValue).toMatch(CDN_URL)
    expect(widget.last('required').action).toBe('unset')
    expect(await widget.submit()).toMatchObject({valid: true, value: lastValue()})
  })

  it('rejects files that fail validation', async () => {
    await mount({solution: 'Inline', imagesOnly: 'Yes'})
    await commands.chooseFiles('From device', [TXT])

    await expect.poll(widgetText).toContain('notes.txt')
    expect(await widget.submit()).toMatchObject({valid: false, value: ''})
  })

  it('is invalid with fewer files than the minimum', async () => {
    await mount({solution: 'Inline', multiple: 'Yes', multipleMin: '2'})
    await commands.chooseFiles('From device', [PNG])

    await expect.poll(() => inWidget(() => document.querySelector('uc-upload-ctx-provider').getAPI().getOutputCollectionState().successCount)).toBe(1)
    expect(await widget.submit()).toMatchObject({valid: false, value: ''})
  })

  it('is invalid when one of the files failed', async () => {
    await mount({solution: 'Inline', multiple: 'Yes', imagesOnly: 'Yes'})
    await commands.chooseFiles('From device', [PNG, TXT])

    await expect.poll(() => inWidget(() => document.querySelector('uc-upload-ctx-provider').getAPI().getOutputCollectionState().status)).toBe('failed')
    expect(await widget.submit()).toMatchObject({valid: false, value: ''})
  })

  it('restores files when a submission is edited', async () => {
    const value = `https://1s4oyld5dc.ucarecd.net/${UUID}/`

    await mount({solution: 'Inline'}, value)

    expect(await widget.submit()).toMatchObject({valid: true, value})
    await expect.poll(widgetText).toContain('restored.png')
    await expect.poll(lastValue).toBe(value)
    expect(await widget.submit()).toMatchObject({valid: true, value})
  })

  it('keeps the submission when a stored URL cannot be restored', async () => {
    await mount({solution: 'Inline'}, 'not a url')

    expect(await widget.submit()).toMatchObject({valid: true, value: 'not a url'})
  })
})

describe('editing a submission', () => {
  const prefixed = (uuid) => `https://1s4oyld5dc.ucarecd.net/${uuid}/`
  const OTHER = '2bac376c-aa7e-4356-861b-dd2657b5bfd3'

  it('submits the stored value while restored files are still loading', async () => {
    await commands.mockUploadApi({infoDelay: 3000})
    await mount({solution: 'Inline'}, prefixed(UUID))
    await expect.poll(() => inWidget(() => document.querySelector('uc-upload-ctx-provider').getAPI().getOutputCollectionState().totalCount)).toBe(1)

    expect(await widget.submit()).toMatchObject({valid: true, value: prefixed(UUID)})
  })

  it('blocks the form while a restored file no longer exists, until it is removed', async () => {
    await commands.mockUploadApi({missing: [UUID]})
    await mount({solution: 'Inline'}, prefixed(UUID))
    await expect.poll(() => inWidget(() => document.querySelector('uc-upload-ctx-provider').getAPI().getOutputCollectionState().status)).toBe('failed')

    await expect.poll(() => widget.last('required')?.action).toBe('set')
    expect(await widget.submit()).toMatchObject({valid: false, value: '', error: {msg: expect.any(String)}})

    await inWidget(() => document.querySelector('uc-upload-ctx-provider').getAPI().removeAllFiles())
    await expect.poll(() => widget.last('required')?.action).toBe('unset')
  })

  it('restores several files', async () => {
    const value = prefixed(UUID) + '\n' + prefixed(OTHER)

    await mount({solution: 'Inline', multiple: 'Yes'}, value)

    await expect.poll(() => inWidget(() => document.querySelector('uc-upload-ctx-provider').getAPI().getOutputCollectionState().successCount)).toBe(2)
    expect(await widget.submit()).toMatchObject({valid: true, value})
  })

  it('keeps values the uploader cannot restore, e.g. URLs off a custom CDN domain', async () => {
    await mount({solution: 'Inline', cdnCname: 'https://cdn.example.com'}, prefixed(UUID))
    await commands.chooseFiles('From device', [PNG])

    await expect.poll(() => lastValue()?.split('\n').length).toBe(2)
    expect(lastValue().split('\n')).toEqual([expect.stringMatching(/^https:\/\/cdn\.example\.com\//), prefixed(UUID)])
    expect(await widget.submit()).toMatchObject({valid: true})
  })

  it('drops restored files the user removes', async () => {
    await mount({solution: 'Inline'}, prefixed(UUID))
    await expect.poll(() => inWidget(() => document.querySelector('uc-upload-ctx-provider').getAPI().getOutputCollectionState().successCount)).toBe(1)

    await inWidget(() => document.querySelector('uc-upload-ctx-provider').getAPI().removeAllFiles())
    await expect.poll(lastValue).toBe('')
    expect(await widget.submit()).toMatchObject({valid: false, value: ''})
  })
})

describe('stand server', () => {
  it.each([
    ['/%', 400],
    ['/.git/config', 403],
    ['/widget-v2/.hidden', 403],
    ['/%2e%2e/%2e%2e/etc/passwd', 404],
    ['/widget-v2/', 200],
  ])('answers %s with %i', async (path, status) => {
    expect(await commands.serverStatus(path)).toBe(status)
  })
})

describe('frame height', () => {
  const api = (method) => inWidget((name) => document.querySelector('uc-upload-ctx-provider').getAPI()[name](), method)
  const clickInModal = (label) => inWidget((text) => [...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === text).click(), label)
  // The frame fits the content plus whatever hangs below it: an open menu or the modal panel
  const heightState = () => inWidget(() => {
    const modal = !!document.querySelector('dialog[open]')
    const hanging = [...document.querySelectorAll(':popover-open, dialog[open]')].map((el) => el.getBoundingClientRect().bottom + (modal ? 16 : 8))

    return {modal, frame: innerHeight, expected: Math.ceil(Math.max(document.body.scrollHeight, ...hanging))}
  })
  const expectFitted = async ({modal}) => {
    await expect.poll(async () => {
      const state = await heightState()

      // Fractional line heights round differently in the frame and in the content, hence the 1px tolerance
      const off = state.frame - state.expected

      return {modal: state.modal, off: Math.abs(off) <= 1 ? 0 : off, parent: widget.frame.style.height === state.frame + 'px'}
    }).toEqual({modal, off: 0, parent: true})
  }

  it.each([
    ['Regular with the plain button', {dynamicButton: 'No'}, 'From device'],
    ['Regular', {dynamicButtonViewMode: 'Menu'}, 'Upload from device'],
    ['Inline', {solution: 'Inline'}, 'From device'],
    ['Minimal', {solution: 'Minimal'}, 'From device'],
  ])('fits the frame in the %s layout: idle, modal, uploads and removal', async (_, settings, source) => {
    const inline = settings.solution === 'Inline'
    const minimal = settings.solution === 'Minimal'
    const dynamic = !settings.solution && settings.dynamicButton !== 'No'

    await mount({multiple: 'Yes', ...settings})
    await expectFitted({modal: false})

    if (!inline) {
      await api('initFlow')
      await expectFitted({modal: true})
      await clickInModal('Cancel')
      await expectFitted({modal: false})
    }

    // Regular and Minimal pick files in the modal; Inline and the dynamic button pick them in place.
    // Minimal closes its modal by itself and lists the files in place; Regular keeps it open until Done.
    if (!inline && !dynamic) await api('initFlow')
    await commands.chooseFiles(source, [PNG, {...PNG, name: 'second.png'}])
    await expect.poll(() => lastValue()?.split('\n').length).toBe(2)
    await expectFitted({modal: !inline && !dynamic && !minimal})

    if (!inline && !dynamic && !minimal) {
      await api('doneFlow')
      await expectFitted({modal: false})
    }

    await api('removeAllFiles')
    await expect.poll(lastValue).toBe('')
    await expectFitted({modal: false})
  })

  it.each(['Auto', 'Menu', 'Toolbar', 'Compact', 'Plain'])('fits the frame to the %s dynamic button', async (dynamicButtonViewMode) => {
    await mount({dynamicButton: 'Yes', dynamicButtonViewMode})

    await expectFitted({modal: false})
  })

  it('fits the frame to inline activities like "From link"', async () => {
    await mount({solution: 'Inline'})
    await expectFitted({modal: false})
    const start = widget.last('size').height

    await inWidget(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'From link').click())
    await expect.poll(() => inWidget(() => !!document.querySelector('uc-url-source input'))).toBe(true)
    await expectFitted({modal: false})

    await api('doneFlow')
    await expect.poll(() => widget.last('size').height).toBe(start)
    await expectFitted({modal: false})
  })

  it('overrides the layered uploader styles without !important', async () => {
    await mount({dynamicButtonViewMode: 'Menu'})
    // Room for the menu is made on press; without it the menu flips over the button
    await inWidget(() => document.querySelector('uc-dynamic-btn [popovertarget]').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true})))
    await expect.poll(() => widget.last('size').height).toBeGreaterThan(100)
    await inWidget(() => document.querySelector('uc-dynamic-btn [popovertarget]').click())
    await expect.poll(() => inWidget(() => {
      const button = document.querySelector('uc-dynamic-btn [popovertarget]').getBoundingClientRect()
      const menu = document.querySelector(':popover-open')

      return {
        gap: menu && Math.round(menu.getBoundingClientRect().top - button.bottom),
        closedDialog: getComputedStyle(document.querySelector('uc-modal > dialog:not([open])')).display,
      }
    })).toEqual({gap: 6, closedDialog: 'none'})
  })

  it('sizes the frame to the modal panel instead of a fixed height', async () => {
    await mount({dynamicButtonViewMode: 'Menu'})
    await expectFitted({modal: false})

    await inWidget(() => document.querySelector('uc-dynamic-btn [popovertarget]').click())
    await inWidget(() => document.querySelector(':popover-open button[aria-label="From link"]').click())
    await expectFitted({modal: true})
    expect(widget.last('size').height).toBeLessThan(400)
    // The panel hangs right under the button, out of the top layer, so without a backdrop (polled: it slides in)
    await expect.poll(() => inWidget(() => {
      const dialog = document.querySelector('dialog[open]')

      return {gap: Math.round(dialog.getBoundingClientRect().top - document.body.scrollHeight), modal: dialog.matches(':modal')}
    })).toEqual({gap: 0, modal: false})

    await api('doneFlow')
    await expectFitted({modal: false})
  })
})

describe('frame size', () => {
  it('grows the frame for the modal and shrinks it back', async () => {
    await mount({dynamicButton: 'No'})
    await expect.poll(() => widget.last('size').height).toBeLessThan(100)
    const closed = widget.last('size').height

    await frame().getByRole('button', {name: /^Upload files/}).click()
    await expect.poll(() => widget.last('size').height).toBeGreaterThan(closed + 100)

    await frame().getByRole('button', {name: 'Cancel'}).click()
    await expect.poll(() => widget.last('size').height).toBe(closed)
  })

  it('gives the inline image editor a usable height', async () => {
    await mount({solution: 'Inline', cloudImageEditorAutoOpen: 'Yes'})
    await commands.chooseFiles('From device', [PNG])

    await expect.poll(() => inWidget(() => document.querySelector('uc-cloud-image-editor')?.getBoundingClientRect().height)).toBe(440)
    await expect.poll(() => widget.last('size').height).toBeGreaterThanOrEqual(440)
  })

  it('makes room for the dynamic button menu on press, so it opens below the button', async () => {
    await mount({dynamicButtonViewMode: 'Menu'})
    await expect.poll(() => widget.last('size').height).toBeLessThan(100)
    const closed = widget.last('size').height

    // Hovering must not move the form
    await inWidget(() => document.querySelector('uc-file-uploader-regular').dispatchEvent(new PointerEvent('pointerenter')))
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(widget.last('size').height).toBe(closed)

    await inWidget(() => document.querySelector('uc-dynamic-btn [popovertarget]').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true})))
    await expect.poll(() => widget.last('size').height).toBeGreaterThan(closed + 100)

    // Already on the first frame after the click, the menu is below the button and fits
    expect(await inWidget(async () => {
      document.querySelector('uc-dynamic-btn [popovertarget]').click()
      await new Promise(requestAnimationFrame)
      const menu = document.querySelector(':popover-open').getBoundingClientRect()

      return {below: menu.top >= document.querySelector('uc-dynamic-btn').getBoundingClientRect().bottom - 4, fits: menu.bottom <= innerHeight}
    })).toEqual({below: true, fits: true})

    await inWidget(() => document.querySelector(':popover-open').hidePopover())
    await expect.poll(() => widget.last('size').height).toBe(closed)
  })

  it('does not grow on hover without a menu', async () => {
    await mount({dynamicButtonViewMode: 'Toolbar'})
    await expect.poll(() => widget.last('size').height).toBeLessThan(100)
    const closed = widget.last('size').height

    await inWidget(() => document.querySelector('uc-file-uploader-regular').dispatchEvent(new PointerEvent('pointerenter')))
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(widget.last('size').height).toBe(closed)
  })
})
