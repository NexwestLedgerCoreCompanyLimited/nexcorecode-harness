import { describe, expect, it } from 'vitest'
import type { NpmPackageLock, RegistryIndex } from './benchmark-npm-resolution.ts'
import {
  assertDualDshInstallLayout,
  assertResolutionWorkBudget,
  buildDualDshRegistry,
  MAX_RESOLUTION_WORK_UNITS,
} from './verify-npm-install-layout.ts'

function validLayout(): NpmPackageLock {
  return {
    lockfileVersion: 3,
    packages: {
      '': { dependencies: { '@nexcorecode/harness': '0.2.0', 'dsh-previous': 'npm:@nexcorecode/harness@0.1.0' } },
      'node_modules/@nexcorecode/cordis': { version: '4.0.1' },
      'node_modules/@nexcorecode/harness': {
        version: '0.2.0',
        dependencies: { '@nexcorecode/harness-child': '^0.2.0' },
        peerDependencies: { '@nexcorecode/cordis': '^4.0.1' },
      },
      'node_modules/@nexcorecode/harness-child': {
        version: '0.2.0',
        dependencies: { '@nexcorecode/harness-leaf': '^0.2.0' },
      },
      'node_modules/@nexcorecode/harness-leaf': { version: '0.2.0' },
      'node_modules/dsh-previous': {
        name: '@nexcorecode/harness',
        version: '0.1.0',
        dependencies: { '@nexcorecode/harness-child': '^0.1.0' },
        peerDependencies: { '@nexcorecode/cordis': '^4.0.1' },
      },
      'node_modules/dsh-previous/node_modules/@nexcorecode/harness-child': {
        version: '0.1.0',
        dependencies: { '@nexcorecode/harness-leaf': '^0.1.0' },
      },
      'node_modules/dsh-previous/node_modules/@nexcorecode/harness-leaf': { version: '0.1.0' },
    },
  }
}

describe('npm install layout verifier', () => {
  it('creates two incompatible versions of every DSH package', () => {
    const index: RegistryIndex = new Map([
      ['@nexcorecode/harness', new Map([['0.1.1-rc.2', {
        name: '@nexcorecode/harness',
        version: '0.1.1-rc.2',
        dependencies: { '@nexcorecode/harness-child': '^0.1.1-rc.2' },
        peerDependencies: { '@nexcorecode/cordis': '^4.0.1' },
      }]])],
      ['@nexcorecode/harness-child', new Map([['0.1.1-rc.2', {
        name: '@nexcorecode/harness-child',
        version: '0.1.1-rc.2',
      }]])],
      ['@nexcorecode/cordis', new Map([['4.0.1', {
        name: '@nexcorecode/cordis',
        version: '4.0.1',
      }]])],
    ])

    const dual = buildDualDshRegistry(index, '0.1.1-rc.2')

    expect([...dual.get('@nexcorecode/harness')?.keys() ?? []]).toEqual(['0.1.0', '0.2.0'])
    expect(dual.get('@nexcorecode/harness')?.get('0.1.0')).toMatchObject({
      version: '0.1.0',
      dependencies: { '@nexcorecode/harness-child': '^0.1.0' },
      peerDependencies: { '@nexcorecode/cordis': '^4.0.1' },
    })
    expect(dual.get('@nexcorecode/harness')?.get('0.2.0')).toMatchObject({
      version: '0.2.0',
      dependencies: { '@nexcorecode/harness-child': '^0.2.0' },
    })
    expect(dual.get('@nexcorecode/cordis')).toBe(index.get('@nexcorecode/cordis'))
  })

  it('accepts isolated DSH releases with one shared Cordis installation', () => {
    expect(assertDualDshInstallLayout(validLayout())).toEqual({
      dshPackagesPerVersion: 3,
      checkedDshEdges: 4,
    })
  })

  it.each([
    ['react', 'node_modules/react'],
    ['react-dom', 'node_modules/react-dom'],
    ['react', 'node_modules/dsh-previous/node_modules/react'],
    ['react-dom', 'node_modules/dsh-previous/node_modules/react-dom'],
  ])('rejects browser runtime %s installed at %s in the DSH-only consumer', (name, path) => {
    const layout = validLayout()
    const packages = { ...layout.packages, [path]: { version: '18.3.1' } }
    expect(() => assertDualDshInstallLayout({ ...layout, packages })).toThrow(
      `${path}: ${name} is a browser build input`,
    )
  })

  it('rejects an internal edge that crosses release versions', () => {
    const layout = validLayout()
    const packages = { ...layout.packages }
    Reflect.deleteProperty(packages, 'node_modules/dsh-previous/node_modules/@nexcorecode/harness-leaf')

    expect(() => assertDualDshInstallLayout({ ...layout, packages })).toThrow(
      'node_modules/dsh-previous/node_modules/@nexcorecode/harness-child: dependencies '
      + '@nexcorecode/harness-leaf resolves to node_modules/@nexcorecode/harness-leaf@0.2.0, expected 0.1.0',
    )
  })

  it('rejects a second Cordis installation', () => {
    const layout = validLayout()
    const packages = {
      ...layout.packages,
      'node_modules/dsh-previous/node_modules/@nexcorecode/cordis': { version: '4.0.1' },
    }

    expect(() => assertDualDshInstallLayout({ ...layout, packages })).toThrow(
      'expected one shared @nexcorecode/cordis',
    )
  })
})

describe('resolution work budget', () => {
  it.each([
    [277, 2524, 699_148],
    [316, 2780, 878_480],
    [316, 2786, 880_376],
    [317, 2786, 883_162],
    [320, 2836, 907_520],
  ])('accepts the measured dual-release graph with %i packages and %i edges', (packages, edges, units) => {
    expect(assertResolutionWorkBudget({ dshPackagesPerVersion: packages, checkedDshEdges: edges }))
      .toBe(units)
  })

  it('accepts a graph exactly at the budget and rejects one internal edge above it', () => {
    const packages = 320
    const edgesAtBudget = Math.floor(MAX_RESOLUTION_WORK_UNITS / packages)

    expect(packages * edgesAtBudget).toBeLessThanOrEqual(MAX_RESOLUTION_WORK_UNITS)
    expect(assertResolutionWorkBudget({ dshPackagesPerVersion: packages, checkedDshEdges: edgesAtBudget }))
      .toBe(packages * edgesAtBudget)
    expect(() => assertResolutionWorkBudget({
      dshPackagesPerVersion: packages,
      checkedDshEdges: Math.ceil(MAX_RESOLUTION_WORK_UNITS / packages),
    })).toThrow(`budget ${String(MAX_RESOLUTION_WORK_UNITS)} unit(s)`)
  })

  it('accepts the headroom and rejects a runaway graph with its own measured counts', () => {
    expect(assertResolutionWorkBudget({ dshPackagesPerVersion: 346, checkedDshEdges: 3298 }))
      .toBe(1_141_108)
    expect(() => assertResolutionWorkBudget({ dshPackagesPerVersion: 500, checkedDshEdges: 3000 }))
      .toThrow(`500 package(s) per release x 3000 internal edge(s) = 1500000 unit(s), budget ${String(MAX_RESOLUTION_WORK_UNITS)} unit(s)`)
  })
})
