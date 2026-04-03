#!/usr/bin/env node
import { execSync } from 'node:child_process'
import { builtinModules } from 'node:module'

const builtins = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
])

const output = execSync(
  `rg -n "^import .* from ['\\\"]([^'\\\"]+)['\\\"]|^import ['\\\"]([^'\\\"]+)['\\\"]|require\\(['\\\"]([^'\\\"]+)['\\\"]\\)" src --no-filename`,
  { encoding: 'utf8' },
)

const packages = new Set()

for (const line of output.split('\n')) {
  const match =
    line.match(/from ['\"]([^'\"]+)['\"]/)
    || line.match(/import ['\"]([^'\"]+)['\"]/)
    || line.match(/require\(['\"]([^'\"]+)['\"]\)/)

  if (!match) continue

  const specifier = match[1]
  if (specifier.startsWith('.') || specifier.startsWith('src/') || specifier.startsWith('bun:')) {
    continue
  }

  const pkg = specifier.startsWith('@')
    ? specifier.split('/').slice(0, 2).join('/')
    : specifier.split('/')[0]

  if (!builtins.has(pkg) && !builtins.has(specifier)) {
    packages.add(pkg)
  }
}

for (const pkg of [...packages].sort()) {
  console.log(pkg)
}
