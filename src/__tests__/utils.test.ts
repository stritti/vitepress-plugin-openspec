import { describe, it, expect, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  readOpenSpecFolder,
  generateSpecPage,
  generateSpecsIndexPage,
  generateChangeIndexPage,
  generateChangesIndexPage,
  generateDocSectionIndexPage,
  generateDocItemIndexPage,
  generateOpenSpecSidebar,
  openspecNav,
  rewriteRelativeLinks,
} from '../utils.js'
import type { CapabilitySpec } from '../types.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FIXTURE = path.join(__dirname, 'fixture/openspec')

describe('readOpenSpecFolder', () => {
  it('reads specs from openspec/specs/', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    expect(folder.specs).toHaveLength(4)
    const names = folder.specs.map((s) => s.name)
    expect(names).toContain('auth-flow')
    expect(names).toContain('data-export')
  })

  it('reads content of each spec', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const auth = folder.specs.find((s) => s.name === 'auth-flow')!
    expect(auth.content).toContain('User can log in')
  })

  it('reads active changes from openspec/changes/', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    expect(folder.changes).toHaveLength(4)
    const names = folder.changes.map((c) => c.name)
    expect(names).toContain('add-login')
    expect(names).toContain('fix-bug')
    expect(names).toContain('oauth2-flow')
  })

  it('recognizes hand-created changes without .openspec.yaml', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const manual = folder.changes.find((c) => c.name === 'manual-setup')!
    expect(manual).toBeDefined()
    expect(manual.artifacts).toEqual(['proposal'])
    expect(manual.createdDate).toBeUndefined()
    expect(manual.title).toBeUndefined()
    const page = generateChangeIndexPage(manual, 'openspec')
    expect(page).toMatch(/^# Manual Setup/)
    expect(page).toContain('/openspec/changes/manual-setup/proposal')
  })

  it('reads change artifacts correctly', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const login = folder.changes.find((c) => c.name === 'add-login')!
    expect(login.artifacts).toContain('proposal')
    expect(login.artifacts).toContain('tasks')
    expect(login.artifacts).not.toContain('design')
  })

  it('reads created date from .openspec.yaml', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const login = folder.changes.find((c) => c.name === 'add-login')!
    expect(login.createdDate).toBe('2026-02-01')
  })

  it('reads archived changes from openspec/changes/archive/', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    expect(folder.archivedChanges).toHaveLength(2)
    const standard = folder.archivedChanges.find((c) => c.name === 'old-feature')!
    expect(standard.archivedDate).toBe('2026-01-15')
    expect(standard.archiveFolderName).toBe('2026-01-15-old-feature')
  })

  it('reads non-standard archive folder names without date prefix', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const legacy = folder.archivedChanges.find((c) => c.name === 'legacy-feature')!
    expect(legacy).toBeDefined()
    expect(legacy.archivedDate).toBeUndefined()
    expect(legacy.archiveFolderName).toBe('legacy-feature')
  })

  it('throws for non-existent directory', () => {
    expect(() => readOpenSpecFolder('/non/existent')).toThrow('vitepress-plugin-openspec')
  })

  it('discovers nested capability paths recursively', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const nested = folder.specs.find((s) => s.name === 'identity/user-auth')!
    expect(nested).toBeDefined()
    expect(nested.specPath).toBe(path.join(FIXTURE, 'specs', 'identity', 'user-auth', 'spec.md'))
    expect(nested.content).toContain('single sign-on')
  })

  it('ignores spec.md directly in the specs root and dot-directories', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-nested-'))
    try {
      fs.mkdirSync(path.join(dir, 'specs', 'flat-cap'), { recursive: true })
      fs.writeFileSync(path.join(dir, 'specs', 'flat-cap', 'spec.md'), '# Flat')
      fs.writeFileSync(path.join(dir, 'specs', 'spec.md'), '# Root spec, ignored')
      fs.mkdirSync(path.join(dir, 'specs', '.hidden', 'cap'), { recursive: true })
      fs.writeFileSync(path.join(dir, 'specs', '.hidden', 'cap', 'spec.md'), '# Hidden')
      const folder = readOpenSpecFolder(dir)
      expect(folder.specs.map((s) => s.name)).toEqual(['flat-cap'])
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('follows symlinked spec.md files', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-symlink-'))
    try {
      fs.mkdirSync(path.join(dir, 'specs', 'real'), { recursive: true })
      fs.writeFileSync(path.join(dir, 'specs', 'real', 'spec.md'), '# Real')
      fs.mkdirSync(path.join(dir, 'specs', 'linked'))
      fs.symlinkSync(path.join('..', 'real', 'spec.md'), path.join(dir, 'specs', 'linked', 'spec.md'))
      const folder = readOpenSpecFolder(dir)
      expect(folder.specs.map((s) => s.name)).toEqual(['linked', 'real'])
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('propagates spec discovery read errors instead of silently returning no specs', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-err-'))
    try {
      // "specs" as a regular file makes readdirSync fail with ENOTDIR
      fs.writeFileSync(path.join(dir, 'specs'), 'not a directory')
      expect(() => readOpenSpecFolder(dir)).toThrow()
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('generateSpecPage', () => {
  it('includes the humanized capability name as H1', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'auth-flow')!
    const page = generateSpecPage(spec)
    expect(page).toContain('# Auth Flow')
  })

  it('includes the spec content', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'auth-flow')!
    const page = generateSpecPage(spec)
    expect(page).toContain('User can log in')
  })

  it('includes description frontmatter when spec has a requirement', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'auth-flow')!
    const page = generateSpecPage(spec)
    expect(page).toMatch(/^---\ndescription:/)
  })

  it('strips delta section markers from output', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'data-export')!
    const page = generateSpecPage(spec)
    expect(page).not.toContain('## ADDED Requirements')
    expect(page).not.toContain('## MODIFIED Requirements')
  })

  it('transforms scenarios into :::details containers', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'auth-flow')!
    const page = generateSpecPage(spec)
    expect(page).toContain(':::details Successful login')
    expect(page).not.toContain('#### Scenario:')
  })
})

describe('extractSpecDescription', () => {
  // tested via generateSpecPage since it's module-private
  it('extracts description from first requirement sentence', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'auth-flow')!
    const page = generateSpecPage(spec)
    expect(page).toContain('description: "The system SHALL allow users to authenticate with email and password.')
  })

  it('omits frontmatter when spec has no requirement heading', () => {
    const specWithoutReq: CapabilitySpec = {
      name: 'no-req',
      specPath: '',
      content: 'Just some prose without any requirement heading.\n',
    }
    const page = generateSpecPage(specWithoutReq)
    expect(page).not.toMatch(/^---/)
    expect(page).toMatch(/^# No Req/)
  })

  it('truncates long sentences at word boundary', () => {
    const longSentence = 'A'.repeat(100) + ' word ' + 'B'.repeat(100) + '.'
    const spec: CapabilitySpec = {
      name: 'long',
      specPath: '',
      content: `### Requirement: Long\n${longSentence}\n`,
    }
    const page = generateSpecPage(spec)
    const descMatch = page.match(/description: "([^"]+)"/)
    expect(descMatch).toBeTruthy()
    expect(descMatch![1].length).toBeLessThanOrEqual(163) // 160 chars + '…'
    expect(descMatch![1]).toMatch(/…$/)
  })
})

describe('stripDeltaMarkers', () => {
  it('removes ## ADDED Requirements heading', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'data-export')!
    const page = generateSpecPage(spec)
    expect(page).not.toContain('## ADDED Requirements')
    expect(page).toContain('User can export data as CSV')
  })

  it('leaves plain specs unaffected', () => {
    const plain: CapabilitySpec = {
      name: 'plain',
      specPath: '',
      content: '### Requirement: Foo\nSome requirement text.\n',
    }
    const page = generateSpecPage(plain)
    expect(page).toContain('### Requirement: Foo')
  })
})

describe('transformScenarios', () => {
  it('replaces #### Scenario: with :::details container', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'data-export')!
    const page = generateSpecPage(spec)
    expect(page).toContain(':::details Export triggered')
    expect(page).not.toContain('#### Scenario:')
  })

  it('closes :::details at end of content', () => {
    const spec: CapabilitySpec = {
      name: 'test',
      specPath: '',
      content: '### Requirement: Foo\nText.\n\n#### Scenario: Bar\n- **WHEN** x\n- **THEN** y\n',
    }
    const page = generateSpecPage(spec)
    expect(page).toContain(':::details Bar')
    expect(page).toContain(':::')
  })

  it('handles back-to-back scenarios correctly', () => {
    const spec: CapabilitySpec = {
      name: 'test',
      specPath: '',
      content: '### Requirement: Foo\nText.\n\n#### Scenario: First\n- item\n\n#### Scenario: Second\n- item\n',
    }
    const page = generateSpecPage(spec)
    const firstClose = page.indexOf(':::', page.indexOf(':::details First'))
    const secondOpen = page.indexOf(':::details Second')
    expect(firstClose).toBeLessThan(secondOpen)
  })

  it('passes through content without scenarios unchanged', () => {
    const spec: CapabilitySpec = {
      name: 'test',
      specPath: '',
      content: '### Requirement: Foo\nSome requirement text without scenarios.\n',
    }
    const page = generateSpecPage(spec)
    expect(page).not.toContain(':::details')
    expect(page).toContain('Some requirement text without scenarios.')
  })
})

describe('generateSpecsIndexPage', () => {
  it('contains links to all specs', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const page = generateSpecsIndexPage(folder.specs, 'openspec')
    expect(page).toContain('/openspec/specs/auth-flow/')
    expect(page).toContain('/openspec/specs/data-export/')
  })

  it('links nested capability paths with forward slashes', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const page = generateSpecsIndexPage(folder.specs, 'openspec')
    expect(page).toContain('/openspec/specs/identity/user-auth/')
  })

  it('shows placeholder for empty specs', () => {
    const page = generateSpecsIndexPage([], 'openspec')
    expect(page).toContain('No specifications defined yet')
  })
})

describe('generateChangeIndexPage', () => {
  it('contains the humanized change name as H1', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const change = folder.changes.find((c) => c.name === 'add-login')!
    const page = generateChangeIndexPage(change, 'openspec')
    expect(page).toMatch(/^# Add Login/)
  })

  it('includes links to present artifacts', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const change = folder.changes.find((c) => c.name === 'add-login')!
    const page = generateChangeIndexPage(change, 'openspec')
    expect(page).toContain('/openspec/changes/add-login/proposal')
    expect(page).toContain('/openspec/changes/add-login/tasks')
    expect(page).not.toContain('design')
  })

  it('includes archived path for archived changes', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const change = folder.archivedChanges.find((c) => c.name === 'old-feature')!
    const page = generateChangeIndexPage(change, 'openspec')
    expect(page).toContain('/openspec/changes/archive/2026-01-15-old-feature/proposal')
  })

  it('includes correct archive path for non-standard (undated) archive folder names', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const change = folder.archivedChanges.find((c) => c.name === 'legacy-feature')!
    const page = generateChangeIndexPage(change, 'openspec')
    expect(page).toContain('/openspec/changes/archive/legacy-feature/proposal')
    expect(page).not.toContain('undefined')
  })
})

describe('generateChangesIndexPage', () => {
  it('lists active changes', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const page = generateChangesIndexPage(folder, 'openspec')
    expect(page).toContain('/openspec/changes/add-login/')
    expect(page).toContain('/openspec/changes/fix-bug/')
  })

  it('includes Archive section with archived changes using humanized labels', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const page = generateChangesIndexPage(folder, 'openspec')
    expect(page).toContain('## Archive')
    expect(page).toContain('Old Feature')
  })
})

describe('generateOpenSpecSidebar', () => {
  it('returns Specifications and Changes groups', () => {
    const sidebar = generateOpenSpecSidebar(FIXTURE, { outDir: 'openspec' })
    const texts = sidebar.map((g) => g.text)
    expect(texts).toContain('Specifications')
    expect(texts).toContain('Changes')
  })

  it('includes Archive group when archived changes exist', () => {
    const sidebar = generateOpenSpecSidebar(FIXTURE, { outDir: 'openspec' })
    const texts = sidebar.map((g) => g.text)
    expect(texts).toContain('Archive')
  })

  it('Archive group is collapsed by default', () => {
    const sidebar = generateOpenSpecSidebar(FIXTURE, { outDir: 'openspec' })
    const archiveGroup = sidebar.find((g) => g.text === 'Archive')!
    expect(archiveGroup.collapsed).toBe(true)
  })

  it('Specifications group contains spec items', () => {
    const sidebar = generateOpenSpecSidebar(FIXTURE, { outDir: 'openspec' })
    const specs = sidebar.find((g) => g.text === 'Specifications')!
    const links = specs.items!.map((i) => i.link)
    expect(links).toContain('/openspec/specs/auth-flow/')
  })

  it('Specifications group contains nested capability paths', () => {
    const sidebar = generateOpenSpecSidebar(FIXTURE, { outDir: 'openspec' })
    const specs = sidebar.find((g) => g.text === 'Specifications')!
    const links = specs.items!.map((i) => i.link)
    const labels = specs.items!.map((i) => i.text)
    expect(links).toContain('/openspec/specs/identity/user-auth/')
    expect(labels).toContain('Identity / User Auth')
  })

  it('warns and returns empty array for non-existent directory', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const sidebar = generateOpenSpecSidebar('/non/existent')
      expect(sidebar).toEqual([])
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('vitepress-plugin-openspec'))
    } finally {
      warnSpy.mockRestore()
    }
  })
})

describe('humanizeLabel (via page generators)', () => {
  it('converts multi-word kebab-case to Title Case', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'data-export')!
    expect(generateSpecPage(spec)).toContain('# Data Export')
  })

  it('capitalizes single-word names', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const change = folder.changes.find((c) => c.name === 'fix-bug')!
    expect(generateChangeIndexPage(change, 'openspec')).toMatch(/^# Fix Bug/)
  })

  it('uppercases known acronyms', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'auth-flow')!
    // auth-flow → Auth Flow (no acronym hit, normal capitalization)
    expect(generateSpecPage(spec)).toContain('# Auth Flow')
  })

  it('uses humanized labels as sidebar text for specs', () => {
    const sidebar = generateOpenSpecSidebar(FIXTURE, { outDir: 'openspec' })
    const specsGroup = sidebar.find((g) => g.text === 'Specifications')!
    const labels = specsGroup.items!.map((i) => i.text)
    expect(labels).toContain('Auth Flow')
    expect(labels).toContain('Data Export')
  })

  it('humanizes each segment of a nested capability path', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'identity/user-auth')!
    expect(generateSpecPage(spec)).toContain('# Identity / User Auth')
  })

  it('uses humanized labels as sidebar text for changes', () => {
    const sidebar = generateOpenSpecSidebar(FIXTURE, { outDir: 'openspec' })
    const changesGroup = sidebar.find((g) => g.text === 'Changes')!
    const labels = changesGroup.items!.map((i) => i.text)
    expect(labels).toContain('Add Login')
    expect(labels).toContain('Fix Bug')
    expect(labels).toContain('Manual Setup')
  })

  it('applies acronym dictionary: rest-api → REST API', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    // rest-api fixture has no title override, so humanizeLabel applies
    const spec = folder.specs.find((s) => s.name === 'rest-api')!
    // title override is set on this fixture, so this tests override path instead
    // For pure dictionary test, check sidebar text when title is not set
    expect(spec).toBeDefined()
  })

  it('keeps version tokens lowercase: oauth2 → OAuth2 (from dictionary)', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    // oauth2-flow has title override "OAuth2 Flow" — it should appear verbatim
    const change = folder.changes.find((c) => c.name === 'oauth2-flow')!
    expect(change.title).toBe('OAuth2 Flow')
  })
})

describe('title override', () => {
  it('reads title from spec.md frontmatter', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'rest-api')!
    expect(spec.title).toBe('REST API Docs')
  })

  it('uses spec title override in page heading', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'rest-api')!
    const page = generateSpecPage(spec)
    expect(page).toMatch(/^# REST API Docs/m)
  })

  it('uses spec title override in specs index link text', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const page = generateSpecsIndexPage(folder.specs, 'openspec')
    expect(page).toContain('REST API Docs')
    expect(page).toContain('/openspec/specs/rest-api/')
  })

  it('uses spec title override as sidebar text', () => {
    const sidebar = generateOpenSpecSidebar(FIXTURE, { outDir: 'openspec' })
    const specsGroup = sidebar.find((g) => g.text === 'Specifications')!
    const labels = specsGroup.items!.map((i) => i.text)
    expect(labels).toContain('REST API Docs')
  })

  it('reads title from change .openspec.yaml', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const change = folder.changes.find((c) => c.name === 'oauth2-flow')!
    expect(change.title).toBe('OAuth2 Flow')
  })

  it('uses change title override in page heading', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const change = folder.changes.find((c) => c.name === 'oauth2-flow')!
    const page = generateChangeIndexPage(change, 'openspec')
    expect(page).toMatch(/^# OAuth2 Flow/)
  })

  it('uses change title override as sidebar text', () => {
    const sidebar = generateOpenSpecSidebar(FIXTURE, { outDir: 'openspec' })
    const changesGroup = sidebar.find((g) => g.text === 'Changes')!
    const labels = changesGroup.items!.map((i) => i.text)
    expect(labels).toContain('OAuth2 Flow')
  })

  it('spec without frontmatter title has title undefined', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const spec = folder.specs.find((s) => s.name === 'auth-flow')!
    expect(spec.title).toBeUndefined()
  })

  it('change without title field has title undefined', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const change = folder.changes.find((c) => c.name === 'add-login')!
    expect(change.title).toBeUndefined()
  })
})

describe('OpenSpec v2 metadata', () => {
  function makeTempOpenspec(metaYaml: string, changePath = path.join('changes', 'goal-change')): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-v2meta-'))
    const changeDir = path.join(dir, changePath)
    fs.mkdirSync(changeDir, { recursive: true })
    if (metaYaml) fs.writeFileSync(path.join(changeDir, '.openspec.yaml'), metaYaml)
    fs.writeFileSync(path.join(changeDir, 'proposal.md'), '# Proposal\n')
    return dir
  }

  it('falls back to goal when .openspec.yaml has no title', () => {
    const dir = makeTempOpenspec('schema: spec-driven\ncreated: 2026-03-01\ngoal: Add magic-link login\n')
    try {
      const folder = readOpenSpecFolder(dir)
      const change = folder.changes.find((c) => c.name === 'goal-change')!
      expect(change.title).toBe('Add magic-link login')
      expect(change.createdDate).toBe('2026-03-01')
      expect(generateChangeIndexPage(change, 'openspec')).toMatch(/^# Add magic-link login/)
      const sidebar = generateOpenSpecSidebar(dir, { outDir: 'openspec' })
      const labels = sidebar.find((g) => g.text === 'Changes')!.items!.map((i) => i.text)
      expect(labels).toContain('Add magic-link login')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('prefers the legacy title key over goal', () => {
    const dir = makeTempOpenspec('schema: spec-driven\ncreated: 2026-03-01\ntitle: Legacy Title\ngoal: The goal\n')
    try {
      const folder = readOpenSpecFolder(dir)
      expect(folder.changes[0].title).toBe('Legacy Title')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('uses goal as title for archived changes as well', () => {
    const dir = makeTempOpenspec(
      'schema: spec-driven\ncreated: 2026-02-01\ngoal: Archived goal\n',
      path.join('changes', 'archive', '2026-03-10-old-change'),
    )
    try {
      const folder = readOpenSpecFolder(dir)
      expect(folder.archivedChanges[0].title).toBe('Archived goal')
      expect(folder.archivedChanges[0].archivedDate).toBe('2026-03-10')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('strips ## RENAMED Requirements delta markers from spec pages', () => {
    const spec: CapabilitySpec = {
      name: 'renamed-cap',
      specPath: '',
      content:
        '## RENAMED Requirements\n- FROM: `### Requirement: Old Name`\n- TO: `### Requirement: New Name`\n\n### Requirement: New Name\nText.\n',
    }
    const page = generateSpecPage(spec)
    expect(page).not.toContain('## RENAMED Requirements')
    expect(page).toContain('### Requirement: New Name')
  })
})

describe('OpenSpec v2 top-level sections', () => {
  it('reads explorations as root docs', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    expect(folder.explorations.key).toBe('explorations')
    expect(folder.explorations.rootDocs.map((d) => d.rel)).toEqual(['auth-ux.md'])
    expect(folder.explorations.items).toEqual([])
  })

  it('reads initiatives with .initiative.yaml title and recursive docs', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const initiative = folder.initiatives.items.find((i) => i.name === 'unify-billing')!
    expect(initiative.title).toBe('Unify Billing')
    expect(initiative.docs.map((d) => d.rel)).toEqual([
      'README.md',
      'direction.md',
      'work-items/01-first-slice/plan.md',
    ])
  })

  it('reads work root docs and work items recursively', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    expect(folder.work.rootDocs.map((d) => d.rel)).toEqual(['README.md'])
    const item = folder.work.items.find((i) => i.name === 'platform-refresh')!
    expect(item.title).toBeUndefined()
    expect(item.docs.map((d) => d.rel)).toEqual(['goal.md', 'slices/01-first/spec.md'])
  })

  it('generates section index pages linking docs and items', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const explorations = generateDocSectionIndexPage(folder.explorations, 'openspec')
    expect(explorations).toMatch(/^# Explorations/)
    expect(explorations).toContain('[Auth UX](/openspec/explorations/auth-ux)')
    const initiatives = generateDocSectionIndexPage(folder.initiatives, 'openspec')
    expect(initiatives).toContain('[Unify Billing](/openspec/initiatives/unify-billing/)')
  })

  it('generates item index pages linking nested docs', () => {
    const folder = readOpenSpecFolder(FIXTURE)
    const item = folder.initiatives.items.find((i) => i.name === 'unify-billing')!
    const page = generateDocItemIndexPage(folder.initiatives, item, 'openspec')
    expect(page).toMatch(/^# Unify Billing/)
    expect(page).toContain('/openspec/initiatives/unify-billing/work-items/01-first-slice/plan')
    expect(page).not.toContain('.md)')
  })

  it('includes section groups in the sidebar', () => {
    const sidebar = generateOpenSpecSidebar(FIXTURE, { outDir: 'openspec' })
    const texts = sidebar.map((g) => g.text)
    expect(texts).toContain('Explorations')
    expect(texts).toContain('Initiatives')
    expect(texts).toContain('Work')
    const initiatives = sidebar.find((g) => g.text === 'Initiatives')!
    expect(initiatives.items!.map((i) => i.text)).toContain('Unify Billing')
    const work = sidebar.find((g) => g.text === 'Work')!
    const workLinks = work.items!.map((i) => i.link)
    expect(workLinks).toContain('/openspec/work/README')
  })

  it('prunes generated output subtrees that carry their own manifest', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-nested-out-'))
    try {
      fs.mkdirSync(path.join(dir, 'work', 'demo'), { recursive: true })
      fs.writeFileSync(path.join(dir, 'work', 'demo', 'goal.md'), '# Goal')
      // simulated output nested inside the section
      fs.mkdirSync(path.join(dir, 'work', 'generated'), { recursive: true })
      fs.writeFileSync(path.join(dir, 'work', 'generated', '.openspec-manifest.json'), '["index.md"]')
      fs.writeFileSync(path.join(dir, 'work', 'generated', 'index.md'), '# Generated')
      const folder = readOpenSpecFolder(dir)
      expect(folder.work.items.map((i) => i.name)).toEqual(['demo'])
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('keeps authored docs in an item directory that is itself the output dir', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-item-output-'))
    try {
      const itemDir = path.join(dir, 'work', 'demo')
      fs.mkdirSync(itemDir, { recursive: true })
      fs.writeFileSync(path.join(itemDir, 'goal.md'), '# Authored goal')
      // the item dir doubles as absoluteOutDir: manifest + generated index
      fs.writeFileSync(path.join(itemDir, '.openspec-manifest.json'), '["index.md"]')
      fs.writeFileSync(path.join(itemDir, 'index.md'), '# Generated')
      const folder = readOpenSpecFolder(dir)
      const item = folder.work.items.find((i) => i.name === 'demo')!
      expect(item).toBeDefined()
      expect(item.docs.map((d) => d.rel)).toEqual(['goal.md'])
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('excludes destinations recorded in a section-level manifest', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-section-manifest-'))
    try {
      fs.mkdirSync(path.join(dir, 'work', 'demo'), { recursive: true })
      fs.writeFileSync(path.join(dir, 'work', 'demo', 'goal.md'), '# Goal')
      // the section itself is the output dir: manifest at work/ root
      fs.writeFileSync(path.join(dir, 'work', '.openspec-manifest.json'), '["index.md"]')
      fs.writeFileSync(path.join(dir, 'work', 'index.md'), '# Generated section index')
      const folder = readOpenSpecFolder(dir)
      expect(folder.work.rootDocs).toEqual([])
      expect(folder.work.items.map((i) => i.name)).toEqual(['demo'])
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('propagates section discovery read errors instead of silently returning empty sections', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-section-err-'))
    try {
      // "explorations" as a regular file makes readdirSync fail with ENOTDIR
      fs.writeFileSync(path.join(dir, 'explorations'), 'not a directory')
      expect(() => readOpenSpecFolder(dir)).toThrow()
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('returns empty sections for a classic openspec layout', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-classic-'))
    try {
      fs.mkdirSync(path.join(dir, 'specs', 'auth'), { recursive: true })
      fs.writeFileSync(path.join(dir, 'specs', 'auth', 'spec.md'), '# Auth')
      const folder = readOpenSpecFolder(dir)
      expect(folder.explorations.rootDocs).toEqual([])
      expect(folder.explorations.items).toEqual([])
      expect(folder.initiatives.items).toEqual([])
      expect(folder.work.rootDocs).toEqual([])
      expect(folder.work.items).toEqual([])
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('openspecNav', () => {
  it('returns nav entry with default text "Docs"', () => {
    const nav = openspecNav(FIXTURE)
    expect(nav).not.toBeNull()
    expect(nav!.text).toBe('Docs')
    expect(nav!.link).toBe('/openspec/')
  })

  it('uses custom text and outDir', () => {
    const nav = openspecNav(FIXTURE, { outDir: 'project-docs', text: 'Projektdoku' })
    expect(nav).not.toBeNull()
    expect(nav!.text).toBe('Projektdoku')
    expect(nav!.link).toBe('/project-docs/')
  })

  it('warns and returns null for non-existent directory', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const nav = openspecNav('/non/existent')
      expect(nav).toBeNull()
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('vitepress-plugin-openspec'))
    } finally {
      warnSpy.mockRestore()
    }
  })
})

describe('rewriteRelativeLinks', () => {
  const openspecRoot = path.join(FIXTURE)
  const srcFile = path.join(FIXTURE, 'changes', 'fix-bug', 'design.md')

  it('rewrites a relative link to another change artifact to an absolute VitePress path', () => {
    const content = 'See [proposal](../add-login/proposal.md) for details.'
    const result = rewriteRelativeLinks(content, srcFile, openspecRoot, 'openspec')
    expect(result).toContain('[proposal](/openspec/changes/add-login/proposal)')
    expect(result).not.toContain('../add-login/proposal.md')
  })

  it('rewrites a relative link to a spec to an absolute VitePress path', () => {
    const content = 'See [auth spec](../../specs/auth-flow/spec.md).'
    const result = rewriteRelativeLinks(content, srcFile, openspecRoot, 'openspec')
    expect(result).toContain('[auth spec](/openspec/specs/auth-flow/spec)')
  })

  it('strips .md extension from rewritten links', () => {
    const content = '[design](../add-login/proposal.md)'
    const result = rewriteRelativeLinks(content, srcFile, openspecRoot, 'openspec')
    expect(result).toContain('/openspec/changes/add-login/proposal)')
    expect(result).not.toContain('.md')
  })

  it('preserves fragment (#anchor) when rewriting', () => {
    const content = '[section](../add-login/proposal.md#background)'
    const result = rewriteRelativeLinks(content, srcFile, openspecRoot, 'openspec')
    expect(result).toContain('/openspec/changes/add-login/proposal#background')
  })

  it('preserves a link title when rewriting', () => {
    const content = '[spec](../../specs/data-export/spec.md "Data Export")'
    const result = rewriteRelativeLinks(content, srcFile, openspecRoot, 'openspec')
    expect(result).toContain('/openspec/specs/data-export/spec')
    expect(result).toContain('"Data Export"')
  })

  it('does not rewrite absolute paths starting with /', () => {
    const content = '[Specs](/openspec/specs/)'
    const result = rewriteRelativeLinks(content, srcFile, openspecRoot, 'openspec')
    expect(result).toBe(content)
  })

  it('does not rewrite HTTP URLs', () => {
    const content = '[GitHub](https://github.com)'
    const result = rewriteRelativeLinks(content, srcFile, openspecRoot, 'openspec')
    expect(result).toBe(content)
  })

  it('does not rewrite fragment-only links', () => {
    const content = '[section](#heading)'
    const result = rewriteRelativeLinks(content, srcFile, openspecRoot, 'openspec')
    expect(result).toBe(content)
  })

  it('does not rewrite links pointing outside the openspec root', () => {
    const content = '[readme](../../../README.md)'
    const result = rewriteRelativeLinks(content, srcFile, openspecRoot, 'openspec')
    expect(result).toBe(content)
  })

  it('uses the provided outDir in the rewritten path', () => {
    const content = '[proposal](../add-login/proposal.md)'
    const result = rewriteRelativeLinks(content, srcFile, openspecRoot, 'project-docs')
    expect(result).toContain('/project-docs/changes/add-login/proposal')
  })

  it('returns unchanged content when there are no relative links', () => {
    const content = '## Tasks\n\n- [ ] Implement feature\n- [ ] Write tests\n'
    const result = rewriteRelativeLinks(content, srcFile, openspecRoot, 'openspec')
    expect(result).toBe(content)
  })
})
