import type { ReactNode } from 'react'

import { StoreIcon } from 'lucide-react'

import { Logo } from '@/components/brand'

/** Split-screen shell for public auth pages: brand hero on the left, page content on the right. */
export function AuthLayout({ children }: { children: ReactNode }) {
	return (
		<main className="min-h-svh bg-background text-foreground lg:grid lg:grid-cols-2">
			<section className="relative flex min-h-svh min-w-0 items-center justify-center overflow-hidden bg-background px-6 py-10 text-foreground sm:px-10 lg:order-2 lg:px-16">
				<div className="pointer-events-none absolute -top-36 -right-36 size-96 rounded-full bg-primary/10 blur-3xl" />
				<div className="pointer-events-none absolute -bottom-48 -left-24 size-96 rounded-full bg-accent-warm/10 blur-3xl" />
				<div className="relative w-full max-w-md">
					<div className="mb-10 lg:hidden">
						<Logo />
					</div>
					{children}
				</div>
			</section>
			<AuthHero />
		</main>
	)
}

function AuthHero() {
	return (
		<section className="relative hidden min-w-0 overflow-hidden bg-invert text-invert-foreground lg:order-1 lg:block">
			<div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.14)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.14)_1px,transparent_1px)] bg-size-[44px_44px] opacity-20" />
			<div className="absolute -top-40 -left-40 size-136 rounded-full border border-invert-foreground/10" />
			<div className="absolute -top-24 -left-24 size-88 rounded-full border border-accent-warm/25" />
			<div className="absolute -right-32 -bottom-40 size-112 rounded-full bg-primary/30 blur-3xl" />
			<div className="relative flex h-full min-h-136 flex-col justify-between p-12 xl:p-16">
				<Logo variant="transparent" showText={false} className="items-start" />
				<div className="max-w-lg py-16">
					<div className="mb-7 flex size-14 items-center justify-center rounded-xl border border-invert-foreground/15 bg-invert-foreground/10 backdrop-blur-sm">
						<StoreIcon aria-hidden="true" className="size-6 text-accent-warm" />
					</div>
					<h2 className="max-w-md text-4xl font-semibold leading-[1.08] tracking-tighter xl:text-5xl">
						Buat setiap hari operasional terasa lebih ringan.
					</h2>
					<p className="mt-6 max-w-sm text-sm leading-6 text-invert-foreground/65">
						Dari satu toko hingga banyak lokasi, Ikki membantu tim Anda tetap selaras dan bergerak
						maju.
					</p>
				</div>
				<div className="flex items-center justify-between border-t border-invert-foreground/15 pt-5 text-xs text-invert-foreground/45">
					<span>Ruang kerja Anda, satu sumber kebenaran.</span>
					<span className="hidden sm:inline">© Ikki</span>
				</div>
			</div>
		</section>
	)
}
