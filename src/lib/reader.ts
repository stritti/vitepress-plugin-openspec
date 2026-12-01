import fs from 'node:fs'
import path from 'node:path'
import { load as yamlLoad } from 'js-yaml'
import type { CapabilitySpec, Change, ChangeArtifact, OpenSpecFolder } from '../types.js'

const ARTIFACT_NAMES: ChangeArtifact[] = ['proposal', 'design', 'tasks']

function readOpenSpecYaml(dir: string): Record<string, unknown> {
  const yamlPath = path.join(dir, '.openspec.yaml')
  if (!fs.existsSync(yamlPath)) return {}
  try {
    return (yamlLoad(fs.readFileSync(yamlPath, 'utf-8')) ?? {}) as Record<string, unknown>
  } catch {
    return {}
  }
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

  return { dir: resolved, specs, changes, archivedChanges }
}
