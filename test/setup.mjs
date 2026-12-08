import {startServer} from './server.mjs'
import {WIDGET_PORT} from '../vitest.config.mjs'

export default async function setup({provide}) {
  const server = await startServer(WIDGET_PORT)

  provide('widgetUrl', `http://127.0.0.1:${WIDGET_PORT}/widget-v2/`)

  return () => new Promise((resolve) => server.close(resolve))
}
