import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { generateOpenSpecPages, withOpenSpec } from '../plugin.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FIXTURE = path.join(__dirname, 'fixture/openspec')

describe('generateOpenSpecPages', () => {
  let tmpDir: string

  afterEach(() => {
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true })
    }
  })

  it('writes root index.md to srcDir/outDir/', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    generateOpenSpecPages({ specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir })
    expect(fs.existsSync(path.join(tmpDir, 'docs', 'index.md'))).toBe(true)
  })

  it('writes specs index and spec pages', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    generateOpenSpecPages({ specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir })
    expect(fs.existsSync(path.join(tmpDir, 'docs', 'specs', 'index.md'))).toBe(true)
    expect(fs.existsSync(path.join(tmpDir, 'docs', 'specs', 'auth-flow', 'index.md'))).toBe(true)
  })

  it('writes changes index', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    generateOpenSpecPages({ specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir })
    expect(fs.existsSync(path.join(tmpDir, 'docs', 'changes', 'index.md'))).toBe(true)
  })

  it('writes pages for nested capability paths', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    generateOpenSpecPages({ specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir })
    const nestedPage = path.join(tmpDir, 'docs', 'specs', 'identity', 'user-auth', 'index.md')
    expect(fs.existsSync(nestedPage)).toBe(true)
    const content = fs.readFileSync(nestedPage, 'utf-8')
    expect(content).toContain('# Identity / User Auth')
    const specsIndex = fs.readFileSync(path.join(tmpDir, 'docs', 'specs', 'index.md'), 'utf-8')
    expect(specsIndex).toContain('/docs/specs/identity/user-auth/')
  })

  it('writes pages for the v2 top-level sections (explorations, initiatives, work)', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    generateOpenSpecPages({ specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir })
    const expected = [
      path.join('docs', 'explorations', 'index.md'),
      path.join('docs', 'explorations', 'auth-ux.md'),
      path.join('docs', 'initiatives', 'index.md'),
      path.join('docs', 'initiatives', 'unify-billing', 'index.md'),
      path.join('docs', 'initiatives', 'unify-billing', 'README.md'),
      path.join('docs', 'initiatives', 'unify-billing', 'work-items', '01-first-slice', 'plan.md'),
      path.join('docs', 'work', 'index.md'),
      path.join('docs', 'work', 'README.md'),
      path.join('docs', 'work', 'platform-refresh', 'index.md'),
      path.join('docs', 'work', 'platform-refresh', 'slices', '01-first', 'spec.md'),
    ]
    for (const rel of expected) {
      expect(fs.existsSync(path.join(tmpDir, rel))).toBe(true)
    }
    const rootIndex = fs.readFileSync(path.join(tmpDir, 'docs', 'index.md'), 'utf-8')
    expect(rootIndex).toContain('/docs/explorations/')
    expect(rootIndex).toContain('/docs/initiatives/')
    expect(rootIndex).toContain('/docs/work/')
    const initiativeIndex = fs.readFileSync(
      path.join(tmpDir, 'docs', 'initiatives', 'unify-billing', 'index.md'),
      'utf-8',
    )
    expect(initiativeIndex).toMatch(/^# Unify Billing/)
  })

  it('root index contains openspec.dev link', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    generateOpenSpecPages({ specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir })
    const content = fs.readFileSync(path.join(tmpDir, 'docs', 'index.md'), 'utf-8')
    expect(content).toContain('openspec.dev')
  })

  it('writes .gitignore into the output directory', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    generateOpenSpecPages({ specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir })
    const gitignorePath = path.join(tmpDir, 'docs', '.gitignore')
    expect(fs.existsSync(gitignorePath)).toBe(true)
    const content = fs.readFileSync(gitignorePath, 'utf-8')
    expect(content).toContain('*')
    expect(content).toContain('!.gitignore')
  })

  it('overwrites an existing .gitignore on re-run (idempotent)', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    generateOpenSpecPages({ specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir })
    const gitignorePath = path.join(tmpDir, 'docs', '.gitignore')
    fs.writeFileSync(gitignorePath, 'stale content', 'utf-8')
    generateOpenSpecPages({ specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir })
    const content = fs.readFileSync(gitignorePath, 'utf-8')
    expect(content).not.toContain('stale content')
    expect(content).toContain('!.gitignore')
  })

  it('warns and writes no files when specDir does not exist', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      generateOpenSpecPages({ specDir: '/non/existent', outDir: 'docs', srcDir: tmpDir })
      expect(fs.existsSync(path.join(tmpDir, 'docs'))).toBe(false)
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('vitepress-plugin-openspec'))
    } finally {
      warnSpy.mockRestore()
    }
  })

  it('rewrites relative links in artifact files to absolute VitePress paths', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    generateOpenSpecPages({ specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir })
    // fix-bug/design.md has relative links; verify they are rewritten in the output
    const destDesign = path.join(tmpDir, 'docs', 'changes', 'fix-bug', 'design.md')
    expect(fs.existsSync(destDesign)).toBe(true)
    const content = fs.readFileSync(destDesign, 'utf-8')
    // Relative links to other changes should become absolute VitePress paths
    expect(content).toContain('/docs/changes/add-login/proposal')
    expect(content).not.toContain('../add-login/proposal.md')
    // Relative links to specs should also be rewritten
    expect(content).toContain('/docs/specs/auth-flow/spec')
    expect(content).not.toContain('../../specs/auth-flow/spec.md')
    // HTTP URLs and absolute paths must remain unchanged
    expect(content).toContain('https://github.com')
    expect(content).toContain('/docs/specs/')
  })
})

describe('withOpenSpec', () => {
  let tmpDir: string

  afterEach(() => {
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true })
    }
  })

  it('returns config with openspec Vite plugin added', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    const result = withOpenSpec({}, { specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir }) as Record<string, unknown>
    const plugins = (result.vite as { plugins: { name: string }[] }).plugins
    expect(plugins.some((p) => p.name === 'vitepress-plugin-openspec')).toBe(true)
  })

  it('calls generateOpenSpecPages (output files exist)', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    withOpenSpec({} as Record<string, unknown>, { specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir })
    expect(fs.existsSync(path.join(tmpDir, 'docs', 'index.md'))).toBe(true)
  })

  it('prepends nav entry when themeConfig.nav exists', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    const result = withOpenSpec(
      { themeConfig: { nav: [{ text: 'Home', link: '/' }] } },
      { specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir },
    )
    const nav = (result.themeConfig as { nav: { text: string }[] }).nav
    expect(nav[0].text).not.toBe('Home')
    expect(nav[1]).toEqual({ text: 'Home', link: '/' })
  })

  it('injects sidebar under the correct key', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    const result = withOpenSpec(
      { themeConfig: { sidebar: {} } },
      { specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir },
    )
    const sidebar = (result.themeConfig as { sidebar: Record<string, unknown> }).sidebar
    expect(sidebar['/docs/']).toBeDefined()
  })

  it('skips nav injection when nav: false', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    const result = withOpenSpec(
      { themeConfig: { nav: [{ text: 'Home', link: '/' }] } },
      { specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir, nav: false },
    )
    const nav = (result.themeConfig as { nav: { text: string }[] }).nav
    expect(nav).toHaveLength(1)
    expect(nav[0]).toEqual({ text: 'Home', link: '/' })
  })

  it('skips sidebar injection when sidebar: false', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    const result = withOpenSpec(
      { themeConfig: { sidebar: {} } },
      { specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir, sidebar: false },
    )
    const sidebar = (result.themeConfig as { sidebar: Record<string, unknown> }).sidebar
    expect(Object.keys(sidebar)).toHaveLength(0)
  })

  it('preserves existing Vite plugins', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    const myPlugin = { name: 'my-plugin' }
    const result = withOpenSpec(
      { vite: { plugins: [myPlugin] } },
      { specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir },
    )
    const plugins = (result.vite as { plugins: { name: string }[] }).plugins
    expect(plugins.some((p) => p.name === 'my-plugin')).toBe(true)
    expect(plugins.some((p) => p.name === 'vitepress-plugin-openspec')).toBe(true)
  })

  it('does not prepend nav entry when specDir is missing', () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-test-'))
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const result = withOpenSpec(
        { themeConfig: { nav: [{ text: 'Home', link: '/' }] } },
        { specDir: '/non/existent', outDir: 'docs', srcDir: tmpDir },
      )
      const nav = (result.themeConfig as { nav: { text: string }[] }).nav
      expect(nav).toHaveLength(1)
      expect(nav[0]).toEqual({ text: 'Home', link: '/' })
    } finally {
      warnSpy.mockRestore()
    }
  })
})

describe('sixth-round review fixes', () => {
  let tmpDir: string
  const originalCwd = process.cwd()

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-sixth-'))
  })

  afterEach(() => {
    process.chdir(originalCwd)
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('normalizes an array sidebar to object form and injects under the route key', () => {
    const existing = [{ text: 'Home', link: '/' }]
    const result = withOpenSpec(
      { themeConfig: { sidebar: existing } },
      { specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir },
    )
    const sidebar = (result.themeConfig as unknown as { sidebar: Record<string, unknown> }).sidebar
    expect(Array.isArray(sidebar)).toBe(false)
    expect(sidebar['/']).toEqual(existing)
    expect(sidebar['/docs/']).toBeDefined()
  })

  it('does not touch a pre-existing custom sidebar entry for the openspec route', () => {
    const custom = [{ text: 'My custom section', link: '/other/' }]
    const result = withOpenSpec(
      { themeConfig: { sidebar: { '/docs/': custom } } },
      { specDir: FIXTURE, outDir: 'docs', srcDir: tmpDir },
    )
    const sidebar = (result.themeConfig as { sidebar: Record<string, unknown> }).sidebar as Record<string, unknown>
    expect(sidebar['/docs/']).toEqual(custom)
  })
})
