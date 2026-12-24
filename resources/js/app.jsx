import '../css/app.css'
import { createInertiaApp } from '@inertiajs/react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { GlobalConfirmHost } from './shared/components/ConfirmDialog'

const queryClientOptions = {
    defaultOptions: {
        queries: {
            refetchOnWindowFocus: false,
            retry: 1,
            staleTime: 1000 * 60 * 5, // 5 minutes
        },
    },
}

const clientQueryClient = new QueryClient(queryClientOptions)

createInertiaApp({
    resolve: (name) => {
        const pages = import.meta.glob('./features/**/*.jsx', { eager: true })
        return pages[`./features/${name}.jsx`].default
    },
    setup({ el, App, props }) {
        const queryClient = el ? clientQueryClient : new QueryClient(queryClientOptions)
        const app = (
            <QueryClientProvider client={queryClient}>
                <App {...props} />
                <GlobalConfirmHost />
            </QueryClientProvider>
        )

        if (!el) return app

        createRoot(el).render(app)
    },
})