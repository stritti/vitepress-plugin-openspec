import fs from 'node:fs'
import path from 'node:path'
import { load as yamlLoad } from 'js-yaml'
import type {
  CapabilitySpec,
  Change,
  ChangeArtifact,
  DocSection,
  DocSectionKey,
  MarkdownDoc,
  OpenSpecFolder,
} from '../types.js'

const ARTIFACT_NAMES: ChangeArtifact[] = ['proposal', 'design', 'tasks']

function readYamlFile(filePath: string): Record<string, unknown> {
  if (!fs.existsSync(filePath)) return {}
  try {
    return (yamlLoad(fs.readFileSync(filePath, 'utf-8')) ?? {}) as Record<string, unknown>
  } catch {
    return {}
  }
}

function readOpenSpecYaml(dir: string): Record<string, unknown> {
  return readYamlFile(path.join(dir, '.openspec.yaml'))
}

const ACRONYM_DICT: Record<string, string> = {
  api: 'API',
  rest: 'REST',
  graphql: 'GraphQL',
  grpc: 'gRPC',
  openapi: 'OpenAPI',
  oauth: 'OAuth',
  oauth2: 'OAuth2',
  http: 'HTTP',
  https: 'HTTPS',
  url: 'URL',
  uri: 'URI',
  sdk: 'SDK',
  ui: 'UI',
  ux: 'UX',
  id: 'ID',
  db: 'DB',
  sql: 'SQL',
  css: 'CSS',
  html: 'HTML',
  json: 'JSON',
  yaml: 'YAML',
  xml: 'XML',
  jwt: 'JWT',
  ci: 'CI',
  cd: 'CD',
}

export function humanizeLabel(name: string): string {
  if (!name) return ''
  return name
    .split('/')
    .map((segment) =>
      segment
        .split('-')
        .map((word) => {
          if (/^v\d+$/.test(word)) return word
          return ACRONYM_DICT[word] ?? (word.charAt(0).toUpperCase() + word.slice(1))
        })
        .join(' '),
    )
    .join(' / ')
}

/**
 * Recursively discovers every `spec.md` under a specs root, so both the flat
 * `specs/<capability>/spec.md` layout and nested `specs/<area>/<capability>/spec.md`
 * layouts (OpenSpec v2 capability paths) are found. A `spec.md` directly in the
 * root is ignored, and dot-directories are skipped. The returned name is the
 * capability path relative to the specs root, forward-slash separated.
 */
export function discoverSpecPaths(specsDir: string): { name: string; specPath: string }[] {
  const results: { name: string; specPath: string }[] = []
  const walk = (dir: string, segments: string[]): void => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch (err) {
      // A directory that vanished mid-walk is fine; any other read failure
      // (EACCES, EIO, ENOTDIR, ...) must propagate so generation aborts and
      // preserves the previous output instead of rendering an empty spec set.
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return
      throw err
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      if (entry.isDirectory()) {
        walk(path.join(dir, entry.name), [...segments, entry.name])
      } else if (entry.name === 'spec.md' && segments.length > 0) {
        const specPath = path.join(dir, entry.name)
        // statSync follows symlinks: a symlinked spec.md is real content
        // (Dirent.isFile() alone would drop it). Dangling links are skipped.
        try {
          if (fs.statSync(specPath).isFile()) {
            results.push({ name: segments.join('/'), specPath })
          }
        } catch {
          // dangling symlink: not content
        }
      }
    }
  }
  walk(specsDir, [])
  return results.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

function parseFrontmatterTitle(content: string): string | undefined {
  const match = content.match(/^---\s*\n(?:.*\n)*?title:\s*['"]?([^\n'"]+)['"]?\s*\n/)
  return match?.[1]?.trim() || undefined
}

function formatDate(val: unknown): string | undefined {
  if (!val) return undefined
  if (val instanceof Date) return val.toISOString().slice(0, 10)
  return String(val)
}

/**
 * Display title for a change from its `.openspec.yaml`: the legacy `title`
 * key wins, otherwise OpenSpec v2's `goal` key is used.
 */
function changeTitle(meta: Record<string, unknown>): string | undefined {
  const val = meta.title ?? meta.goal
  return val ? String(val) : undefined
}

function readArtifacts(dir: string): ChangeArtifact[] {
  return ARTIFACT_NAMES.filter((name) => fs.existsSync(path.join(dir, `${name}.md`)))
}

/**
 * Markers that identify a directory directly under `changes/` as a change.
 * Mirrors OpenSpec's own change-root markers: `.openspec.yaml` is written by
 * `openspec new change`, and hand-created changes are recognized by their
 * artifact files (a missing `.openspec.yaml` is valid in OpenSpec v2).
 */
const CHANGE_ROOT_MARKERS = ['.openspec.yaml', 'proposal.md', 'design.md', 'tasks.md']

export function hasChangeRootMarker(changeDir: string): boolean {
  return CHANGE_ROOT_MARKERS.some((marker) => fs.existsSync(path.join(changeDir, marker)))
}

const MANIFEST_FILENAME = '.openspec-manifest.json'

/**
 * Absolute paths recorded in the generation manifest inside `dir`. When the
 * output directory coincides with (or is nested inside) a scanned source
 * directory, previously generated pages live inside the source tree and must
 * not be rediscovered as authored documents.
 */
function readManifestPaths(dir: string): Set<string> {
  const manifestPath = path.join(dir, MANIFEST_FILENAME)
  if (!fs.existsSync(manifestPath)) return new Set()
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as unknown
    if (!Array.isArray(parsed)) return new Set()
    return new Set(
      parsed.filter((f): f is string => typeof f === 'string').map((f) => path.resolve(dir, f)),
    )
  } catch {
    return new Set()
  }
}

/**
 * Lists markdown files under a directory. With `recursive`, subdirectories are
 * walked (dot-directories are skipped); otherwise only files directly in the
 * directory are returned. `rel` uses forward slashes on every platform.
 * Paths in `exclude` (previously generated output) are skipped.
 */
function listMarkdownFiles(dir: string, recursive: boolean, exclude: Set<string>): MarkdownDoc[] {
  const docs: MarkdownDoc[] = []
  const walk = (current: string, prefix: string, excluded: Set<string>): void => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(current, { withFileTypes: true })
    } catch (err) {
      // A directory that vanished mid-walk is fine; other read failures must
      // propagate so generation aborts instead of cleaning up previous output.
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return
      throw err
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      if (entry.isDirectory()) {
        const childPath = path.join(current, entry.name)
        // A nested output directory carries its own manifest: exclude its
        // recorded destinations, but keep walking so authored documents that
        // live beside generated files in the same directory are preserved.
        const childExclude = new Set([...excluded, ...readManifestPaths(childPath)])
        if (recursive) walk(childPath, `${prefix}${entry.name}/`, childExclude)
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const abs = path.join(current, entry.name)
        if (excluded.has(path.resolve(abs))) continue
        docs.push({ rel: `${prefix}${entry.name}`, abs })
      }
    }
  }
  walk(dir, '', exclude)
  return docs.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0))
}

/** Metadata file read for item titles, per section (initiatives use .initiative.yaml). */
const SECTION_META_FILES: Partial<Record<DocSectionKey, string>> = {
  initiatives: '.initiative.yaml',
}

/**
 * Reads an OpenSpec v2 top-level document section (explorations/, initiatives/,
 * work/): markdown files directly in the section root become `rootDocs`, each
 * subdirectory with at least one markdown file becomes an item whose docs are
 * discovered recursively. Returns an empty section when the directory is missing.
 */
function readDocSection(rootDir: string, key: DocSectionKey, exclude: Set<string>): DocSection {
  const section: DocSection = { key, rootDocs: [], items: [] }
  const sectionDir = path.join(rootDir, key)
  if (!fs.existsSync(sectionDir)) return section
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(sectionDir, { withFileTypes: true })
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return section
    throw err
  }
  // A section that is itself the output directory carries a manifest; its
  // recorded destinations are excluded as well.
  const sectionExclude = new Set([...exclude, ...readManifestPaths(sectionDir)])
  const metaFile = SECTION_META_FILES[key]
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const entryPath = path.join(sectionDir, entry.name)
    if (entry.isDirectory()) {
      // An item directory may itself be (or contain) the output directory;
      // exclude its manifest-recorded destinations but keep its authored docs.
      const itemExclude = new Set([...sectionExclude, ...readManifestPaths(entryPath)])
      const docs = listMarkdownFiles(entryPath, true, itemExclude)
      if (docs.length === 0) continue
      const meta = metaFile ? readYamlFile(path.join(entryPath, metaFile)) : {}
      section.items.push({
        name: entry.name,
        title: meta.title ? String(meta.title) : undefined,
        dir: entryPath,
        docs,
      })
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      if (sectionExclude.has(path.resolve(entryPath))) continue
      section.rootDocs.push({ rel: entry.name, abs: entryPath })
    }
  }
  section.rootDocs.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0))
  section.items.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  return section
}

/**
 * Scans an openspec/ directory and returns a structured representation of all
 * canonical specs, active changes, and archived changes.
 *
 * Throws if the directory does not exist.
 */
export function readOpenSpecFolder(dir: string): OpenSpecFolder {
  const resolved = path.resolve(dir)
  if (!fs.existsSync(resolved)) {
    throw new Error(`[vitepress-plugin-openspec] openspec directory not found: ${resolved}`)
  }

  // --- Canonical specs ---
  const specs: CapabilitySpec[] = []
  const specsDir = path.join(resolved, 'specs')
  if (fs.existsSync(specsDir)) {
    for (const { name, specPath } of discoverSpecPaths(specsDir)) {
      const content = fs.readFileSync(specPath, 'utf-8')
      specs.push({
        name,
        title: parseFrontmatterTitle(content),
        specPath,
        content,
      })
    }
  }

  // --- Active changes ---
  const changes: Change[] = []
  const changesDir = path.join(resolved, 'changes')
  if (fs.existsSync(changesDir)) {
    for (const entry of fs.readdirSync(changesDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === 'archive') continue
      const changeDir = path.join(changesDir, entry.name)
      if (!hasChangeRootMarker(changeDir)) continue
      const meta = readOpenSpecYaml(changeDir)
      changes.push({
        name: entry.name,
        title: changeTitle(meta),
        dir: changeDir,
        artifacts: readArtifacts(changeDir),
        createdDate: formatDate(meta.created),
      })
    }
  }

  // --- Archived changes ---
  const archivedChanges: Change[] = []
  const archiveDir = path.join(changesDir, 'archive')
  if (fs.existsSync(archiveDir)) {
    for (const entry of fs.readdirSync(archiveDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const changeDir = path.join(archiveDir, entry.name)
      const meta = readOpenSpecYaml(changeDir)
      const match = entry.name.match(/^(\d{4}-\d{2}-\d{2})-(.+)$/)
      archivedChanges.push({
        name: match?.[2] ?? entry.name,
        title: changeTitle(meta),
        dir: changeDir,
        artifacts: readArtifacts(changeDir),
        createdDate: formatDate(meta.created),
        archivedDate: match?.[1],
        archiveFolderName: entry.name,
      })
    }
  }

  // --- OpenSpec v2 top-level document sections ---
  const generated = readManifestPaths(resolved)
  const explorations = readDocSection(resolved, 'explorations', generated)
  const initiatives = readDocSection(resolved, 'initiatives', generated)
  const work = readDocSection(resolved, 'work', generated)

  return { dir: resolved, specs, changes, archivedChanges, explorations, initiatives, work }
}
