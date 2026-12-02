import {randomUUID} from 'node:crypto'
import {defineConfig} from 'vitest/config'
import {playwright} from '@vitest/browser-playwright'

export const WIDGET_PORT = 3006

const widgetFrame = (page) => page.frames().find((frame) => frame.url().startsWith(`http://127.0.0.1:${WIDGET_PORT}/widget-v2/`))

const fileInfo = (uuid, {name = 'restored.png', type = 'image/png', size = 4458} = {}) => {
  const image = type.startsWith('image/') ? {width: 1000, height: 200, format: type.split('/')[1].toUpperCase(), dpi: null, sequence: false, color_mode: 'RGB', orientation: null, geo_location: null, datetime_original: null} : null

  return {
    uuid, file_id: uuid, size, total: size, done: size, original_filename: name, filename: name, mime_type: type,
    is_image: !!image, is_ready: true, is_stored: true, image_info: image, video_info: null, metadata: {},
    content_info: {mime: {mime: type, type: type.split('/')[0], subtype: type.split('/')[1]}, ...(image && {image})},
  }
}

// Browser commands run in Node with the Playwright page, so they reach into the cross-origin widget iframe
const commands = {
  // Fake Upload API: /base/ accepts any file, /info/ reports it ready. Telemetry is dropped.
  // `delay` slows uploads, `infoDelay` slows /info/, `missing` UUIDs answer /info/ with 404.
  async mockUploadApi({page}, {delay = 0, infoDelay = 0, missing = []} = {}) {
    const uploaded = new Map()

    await page.unrouteAll({behavior: 'ignoreErrors'})
    await page.route('https://tlm.uploadcare.com/**', (route) => route.fulfill({status: 204}))
    await page.route('https://upload.uploadcare.com/**', async (route) => {
      const url = new URL(route.request().url())

      if (url.pathname === '/base/') {
        const body = route.request().postDataBuffer()?.toString('latin1') || ''
        const uuid = randomUUID()

        uploaded.set(uuid, {
          name: /filename="([^"]+)"/.exec(body)?.[1],
          type: /Content-Type: ([^\r\n]+)\r\n\r\n/.exec(body)?.[1],
        })
        await new Promise((resolve) => setTimeout(resolve, delay))

        return route.fulfill({json: {file: uuid}})
      }
      if (url.pathname === '/info/') {
        const uuid = url.searchParams.get('file_id')

        await new Promise((resolve) => setTimeout(resolve, infoDelay))
        if (missing.includes(uuid)) return route.fulfill({json: {error: {status_code: 404, content: 'File is not found.', error_code: 'FileNotFoundError'}}})

        return route.fulfill({json: fileInfo(uuid, uploaded.get(uuid))})
      }

      return route.fulfill({status: 404, json: {error: {content: 'Not mocked: ' + url.pathname}}})
    })
  },
  // Clicks `button` inside the widget and picks `files` ({name, mimeType, base64}) in the file chooser
  async chooseFiles({page}, button, files) {
    const frame = widgetFrame(page)
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), frame.getByText(button, {exact: true}).first().click()])

    await chooser.setFiles(files.map(({name, mimeType, base64}) => ({name, mimeType, buffer: Buffer.from(base64, 'base64')})))
  },
  // HTTP status of a raw request path (no URL normalisation) to the widget server
  async serverStatus(_, path) {
    const {request} = await import('node:http')

    return new Promise((resolve, reject) => request({host: '127.0.0.1', port: WIDGET_PORT, path}, (res) => {
      res.resume()
      resolve(res.statusCode)
    }).on('error', reject).end())
  },
  // Evaluates a function source inside the widget iframe
  async widgetEval({page}, source, arg) {
    return widgetFrame(page).evaluate(`(${source})(${JSON.stringify(arg)})`)
  },
}

export default defineConfig({
  test: {
    include: ['test/**/*.test.js'],
    globalSetup: 'test/setup.mjs',
    testTimeout: 30_000,
    expect: {poll: {timeout: 15_000}},
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{browser: 'chromium'}],
      commands,
    },
  },
})
