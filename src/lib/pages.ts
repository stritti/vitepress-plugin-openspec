import type { CapabilitySpec, Change, DocCollectionItem, DocSection, OpenSpecFolder } from '../types.js'
import { humanizeLabel } from './reader.js'
import { extractSpecDescription, specTitle, stripDeltaMarkers, transformScenarios } from './markdown.js'

/** Display labels for the OpenSpec v2 top-level document sections. */
export const DOC_SECTION_LABELS: Record<DocSection['key'], string> = {
  explorations: 'Explorations',
  initiatives: 'Initiatives',
  work: 'Work',
}

function docLink(outDir: string, ...segments: string[]): string {
  return `/${[outDir, ...segments].join('/')}`.replace(/\.md$/, '')
}

function docLabel(rel: string): string {
  return humanizeLabel(rel.replace(/\.md$/, ''))
}

/**
 * Generates the index page of a doc section (explorations/, initiatives/, work/),
 * linking root documents and item index pages.
 */
export function generateDocSectionIndexPage(section: DocSection, outDir: string): string {
  const lines: string[] = []
  lines.push(`# ${DOC_SECTION_LABELS[section.key]}`)
  lines.push('')
  if (section.rootDocs.length === 0 && section.items.length === 0) {
    lines.push('*No entries yet.*')
  } else {
    for (const doc of section.rootDocs) {
      lines.push(`- [${docLabel(doc.rel)}](${docLink(outDir, section.key, doc.rel)})`)
    }
    for (const item of section.items) {
      lines.push(`- [${item.title ?? humanizeLabel(item.name)}](${docLink(outDir, section.key, item.name, '')})`)
    }
  }
  lines.push('')
  return lines.join('\n')
}

/**
 * Generates the index page of a doc section item (e.g. initiatives/<id>/),
 * linking all of its markdown documents.
 */
export function generateDocItemIndexPage(section: DocSection, item: DocCollectionItem, outDir: string): string {
  const lines: string[] = []
  lines.push(`# ${item.title ?? humanizeLabel(item.name)}`)
  lines.push('')
  if (item.docs.length === 0) {
    lines.push('*No documents yet.*')
  } else {
    for (const doc of item.docs) {
      lines.push(`- [${docLabel(doc.rel)}](${docLink(outDir, section.key, item.name, doc.rel)})`)
    }
  }
  lines.push('')
  return lines.join('\n')
}

/**
 * Generates VitePress Markdown for a canonical capability spec page.
 */
export function generateSpecPage(spec: CapabilitySpec): string {
  const description = extractSpecDescription(spec.content)
  const transformed = transformScenarios(stripDeltaMarkers(spec.content))
  const lines: string[] = []
  if (description) {
    lines.push('---')
    lines.push(`description: "${description}"`)
    lines.push('---')
    lines.push('')
  }
  lines.push(`# ${specTitle(spec)}`)
  lines.push('')
  lines.push(transformed.trimEnd())
  lines.push('')
  return lines.join('\n')
}

/**
 * Generates the index page listing all canonical specs.
 */
export function generateSpecsIndexPage(specs: CapabilitySpec[], outDir: string): string {
  const lines: string[] = []
  lines.push('# Specifications')
  lines.push('')
  lines.push('Canonical capability specifications for this project.')
  lines.push('')
  if (specs.length === 0) {
    lines.push('*No specifications defined yet.*')
  } else {
    for (const spec of specs) {
      lines.push(`- [${specTitle(spec)}](/${outDir}/specs/${spec.name}/)`)
    }
  }
  lines.push('')
  return lines.join('\n')
}

/**
 * Generates the index page for a single change.
 */
export function generateChangeIndexPage(change: Change, outDir: string): string {
  const lines: string[] = []
  lines.push(`# ${change.title ?? humanizeLabel(change.name)}`)
  lines.push('')
  if (change.createdDate) {
    lines.push(`**Created:** ${change.createdDate}`)
    lines.push('')
  }
  if (change.archivedDate) {
    lines.push(`**Archived:** ${change.archivedDate}`)
    lines.push('')
  }
  lines.push('## Artifacts')
  lines.push('')
  const prefix = change.archiveFolderName
    ? `/${outDir}/changes/archive/${change.archiveFolderName}`
    : `/${outDir}/changes/${change.name}`
  for (const artifact of change.artifacts) {
    const label = artifact.charAt(0).toUpperCase() + artifact.slice(1)
    lines.push(`- [${label}](${prefix}/${artifact})`)
  }
  lines.push('')
  return lines.join('\n')
}

/**
 * Generates the changes overview page listing active and archived changes.
 */
export function generateChangesIndexPage(folder: OpenSpecFolder, outDir: string): string {
  const lines: string[] = []
  lines.push('# Changes')
  lines.push('')
  if (folder.changes.length === 0) {
    lines.push('*No active changes.*')
  } else {
    lines.push('## Active')
    lines.push('')
    for (const change of folder.changes) {
      const date = change.createdDate ? ` *(${change.createdDate})*` : ''
      lines.push(`- [${change.title ?? humanizeLabel(change.name)}](/${outDir}/changes/${change.name}/)${date}`)
    }
  }
  if (folder.archivedChanges.length > 0) {
    lines.push('')
    lines.push('## Archive')
    lines.push('')
    for (const change of folder.archivedChanges) {
      const date = change.archivedDate ? ` *(archived: ${change.archivedDate})*` : ''
      lines.push(
        `- [${change.title ?? humanizeLabel(change.name)}](/${outDir}/changes/archive/${change.archiveFolderName}/)${date}`,
      )
    }
  }
  lines.push('')
  return lines.join('\n')
}

/**
 * Generates the root index page of the openspec documentation section.
 */
export function generateRootIndexPage(folder: OpenSpecFolder, outDir: string): string {
  const lines: string[] = [
    '# Project Documentation',
    '',
    "This section is generated from the project's [OpenSpec](https://openspec.dev/) folder.",
    'OpenSpec is a lightweight, file-based workflow for spec-driven development —',
    'it structures your project\'s capability specifications and change proposals as plain Markdown files.',
    '',
    `- [Specifications](/${outDir}/specs/) — canonical capability specs`,
    `- [Changes](/${outDir}/changes/) — active and archived change proposals`,
    '',
  ]
  const sectionDescriptions: Record<DocSection['key'], string> = {
    explorations: 'exploration notes',
    initiatives: 'coordination initiatives',
    work: 'high-level work items',
  }
  for (const section of [folder.explorations, folder.initiatives, folder.work]) {
    if (section.rootDocs.length > 0 || section.items.length > 0) {
      lines.push(`- [${DOC_SECTION_LABELS[section.key]}](/${outDir}/${section.key}/) - ${sectionDescriptions[section.key]}`)
    }
  }
  lines.push('')
  return lines.join('\n')
}
