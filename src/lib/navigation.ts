import fs from 'node:fs'
import path from 'node:path'
import type { Change, DocSection, NavItem, SidebarItem } from '../types.js'
import { logWarn } from './logger.js'
import { humanizeLabel, readOpenSpecFolder } from './reader.js'
import { specTitle } from './markdown.js'
import { DOC_SECTION_LABELS } from './pages.js'

function resolveExistingSpecDir(specDir: string, context: string): string | undefined {
  const resolved = path.resolve(specDir)
  if (!fs.existsSync(resolved)) {
    logWarn(
      `openspec directory not found: ${path.relative(process.cwd(), resolved)} — skipping ${context}`,
    )
    return undefined
  }
  return resolved
}

function changeItems(change: Change, outDir: string): SidebarItem[] {
  const prefix = change.archiveFolderName
    ? `/${outDir}/changes/archive/${change.archiveFolderName}`
    : `/${outDir}/changes/${change.name}`
  return change.artifacts.map((a) => ({
    text: a.charAt(0).toUpperCase() + a.slice(1),
    link: `${prefix}/${a}`,
  }))
}

/**
 * Returns a VitePress sidebar configuration for the OpenSpec documentation.
 * Includes groups for Specifications, active Changes, and archived Changes.
 */
export function generateOpenSpecSidebar(
  specDir: string,
  options: { outDir?: string } = {},
): SidebarItem[] {
  const outDir = options.outDir ?? 'openspec'
  const resolved = resolveExistingSpecDir(specDir, 'sidebar generation')
  if (!resolved) return []
  const folder = readOpenSpecFolder(resolved)
  const groups: SidebarItem[] = []

  groups.push({
    text: 'Specifications',
    collapsed: false,
    items: [
      { text: 'Overview', link: `/${outDir}/specs/` },
      ...folder.specs.map((s) => ({ text: specTitle(s), link: `/${outDir}/specs/${s.name}/` })),
    ],
  })

  groups.push({
    text: 'Changes',
    collapsed: false,
    items: [
      { text: 'Overview', link: `/${outDir}/changes/` },
      ...folder.changes.map((c) => ({
        text: c.title ?? humanizeLabel(c.name),
        collapsed: true,
        items: changeItems(c, outDir),
      })),
    ],
  })

  if (folder.archivedChanges.length > 0) {
    groups.push({
      text: 'Archive',
      collapsed: true,
      items: folder.archivedChanges.map((c) => ({
        text: c.title ?? humanizeLabel(c.name),
        collapsed: true,
        items: changeItems(c, outDir),
      })),
    })
  }

  for (const section of [folder.explorations, folder.initiatives, folder.work]) {
    const group = docSectionGroup(section, outDir)
    if (group) groups.push(group)
  }

  return groups
}

/**
 * Builds the sidebar group for an OpenSpec v2 doc section, or undefined when
 * the section has no content. Root documents become flat items, subdirectory
 * items become collapsed groups listing their documents.
 */
function docSectionGroup(section: DocSection, outDir: string): SidebarItem | undefined {
  if (section.rootDocs.length === 0 && section.items.length === 0) return undefined
  const items: SidebarItem[] = [{ text: 'Overview', link: `/${outDir}/${section.key}/` }]
  for (const doc of section.rootDocs) {
    const slug = doc.rel.replace(/\.md$/, '')
    items.push({ text: humanizeLabel(slug), link: `/${outDir}/${section.key}/${slug}` })
  }
  for (const item of section.items) {
    items.push({
      text: item.title ?? humanizeLabel(item.name),
      collapsed: true,
      items: item.docs.map((doc) => {
        const slug = doc.rel.replace(/\.md$/, '')
        return { text: humanizeLabel(slug), link: `/${outDir}/${section.key}/${item.name}/${slug}` }
      }),
    })
  }
  return { text: DOC_SECTION_LABELS[section.key], collapsed: false, items }
}

/**
 * Returns a VitePress nav entry for the OpenSpec documentation section.
 */
export function openspecNav(
  specDir: string,
  options: { outDir?: string; text?: string } = {},
): NavItem | null {
  const outDir = options.outDir ?? 'openspec'
  if (!resolveExistingSpecDir(specDir, 'nav generation')) return null
  return {
    text: options.text ?? 'Docs',
    link: `/${outDir}/`,
  }
}
