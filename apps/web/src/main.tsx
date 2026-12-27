// oxlint-disable-next-line import/no-unassigned-import
import './lib/zod-config.ts'
// oxlint-disable-next-line import/no-unassigned-import
import './styles.css'
import ReactDOM from 'react-dom/client'

import { RouterProvider } from '@tanstack/react-router'

import { getRouter } from './router'

const router = getRouter()

const rootElement = document.getElementById('app')!

if (!rootElement.innerHTML) {
	const root = ReactDOM.createRoot(rootElement)
	root.render(<RouterProvider router={router} />)
}
