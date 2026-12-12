/**
 * Module resolution hooks for `node --test`.
 *
 * Node 24 strips TypeScript types natively, but it still resolves ES module
 * specifiers strictly: it will not guess a `.ts` extension, and it knows
 * nothing about the project's `@/` alias. These hooks teach it both, so the
 * test suite can import application modules exactly as the app does.
 */
import { existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SRC = new URL('../src/', import.meta.url)
const EXTENSIONS = ['.ts', '.tsx', '/index.ts', '/index.tsx']

/** Return the first candidate path that exists on disk, else null. */
function probe(baseUrl) {
  const base = fileURLToPath(baseUrl)
  if (existsSync(base) && !base.endsWith('/')) return pathToFileURL(base).href
  for (const extension of EXTENSIONS) {
    const candidate = base + extension
    if (existsSync(candidate)) return pathToFileURL(candidate).href
  }
  return null
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@/')) {
    const found = probe(new URL(specifier.slice(2), SRC))
    if (found) return { url: found, shortCircuit: true }
  }

  if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL) {
    const found = probe(new URL(specifier, context.parentURL))
    if (found) return { url: found, shortCircuit: true }
  }

  return nextResolve(specifier, context)
}
