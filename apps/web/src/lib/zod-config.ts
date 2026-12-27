import { z } from 'zod'

// Zod's JIT probes `new Function`, which the CSP (public/_headers) blocks and reports as a
// violation. Jitless parsing is what runs under that CSP anyway. Must be evaluated before any
// schema module, so main.tsx imports this file first.
z.config({ jitless: true })
