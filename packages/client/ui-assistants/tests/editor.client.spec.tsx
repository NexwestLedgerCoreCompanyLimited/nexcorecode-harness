// @vitest-environment jsdom
/** The create and edit dialog: its fields, the checks on submit, and saving. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeTranslate } from '@nexcorecode/harness-client-test-runtime'
import { AssistantEditor, type AssistantEditorProps } from '../src/client/AssistantEditor.tsx'
import { en } from '../src/client/locales.ts'
import type { AssistantDraft } from '../src/client/roster.ts'

afterEach(cleanup)

const draft: AssistantDraft = { name: '', avatar: '', color: 'blue', role: '', workspaceId: 'w1' }
const workspaces = [{ id: 'w1', title: 'Shop' }, { id: 'w2', title: 'Blog' }]

function mount(overrides: Partial<AssistantEditorProps> = {}) {
  const onSubmit = vi.fn(async (_draft: AssistantDraft): Promise<string | undefined> => undefined)
  const onClose = vi.fn()
  const props: AssistantEditorProps = { mode: 'create', initial: draft, workspaces, onSubmit, onClose, t: makeTranslate(en), ...overrides }
  render(<AssistantEditor {...props} />)
  return { dialog: screen.getByRole('dialog'), onSubmit: props.onSubmit as typeof onSubmit, onClose }
}

describe('AssistantEditor', () => {
  it('asks for a name only once the form is submitted, then saves every field', async () => {
    const { dialog, onSubmit } = mount()
    expect(within(dialog).queryByText(en['editor.nameRequired'])).toBeNull()
    expect(within(dialog).getByText(en['editor.createNote'])).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: en['editor.create'] }))
    expect(within(dialog).getByText(en['editor.nameRequired'])).toBeTruthy()
    const name = within(dialog).getByLabelText(en['editor.name'])
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(onSubmit).not.toHaveBeenCalled()

    fireEvent.change(name, { target: { value: 'Scout' } })
    // The avatar falls back to the name's first letter.
    const avatar = within(dialog).getByLabelText(en['editor.avatar'])
    expect(avatar.getAttribute('placeholder')).toBe('S')
    fireEvent.change(avatar, { target: { value: '🔎' } })
    fireEvent.click(within(dialog).getByRole('radio', { name: en['editor.color.red'] }))
    expect(within(dialog).getByRole('radio', { name: en['editor.color.red'] }).getAttribute('aria-checked')).toBe('true')
    fireEvent.change(within(dialog).getByLabelText(en['editor.role']), { target: { value: 'Find leads' } })
    fireEvent.change(within(dialog).getByLabelText(en['editor.workspace']), { target: { value: 'w2' } })
    fireEvent.click(within(dialog).getByRole('button', { name: en['editor.create'] }))
    await waitFor(() => { expect(onSubmit).toHaveBeenCalledOnce() })
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Scout', avatar: '🔎', color: 'red', role: 'Find leads', workspaceId: 'w2' })
  })

  it('asks for a Workspace when the saved one is gone', () => {
    const { dialog, onSubmit } = mount({ mode: 'edit', initial: { ...draft, name: 'Scout', workspaceId: 'gone' } })
    expect(within(dialog).getByRole('heading', { name: en['editor.editTitle'] })).toBeTruthy()
    expect(within(dialog).getByText(en['editor.editNote'])).toBeTruthy()
    const select = within(dialog).getByLabelText(en['editor.workspace']) as HTMLSelectElement
    expect(select.value).toBe('')
    fireEvent.click(within(dialog).getByRole('button', { name: en['editor.save'] }))
    expect(select.getAttribute('aria-invalid')).toBe('true')
    expect(within(dialog).getAllByText(en['editor.workspaceRequired'])).toHaveLength(2)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('says a Workspace is needed when there is none', () => {
    const { dialog, onSubmit } = mount({ workspaces: [], initial: { ...draft, name: 'Scout', workspaceId: '' } })
    expect(within(dialog).getByText(en['editor.noWorkspace'])).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: en['editor.create'] }))
    expect(within(dialog).queryByText(en['editor.workspaceRequired'])).toBeNull()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('shows saving, ignores a second submit, and shows a failure', async () => {
    let finish: (failure: string | undefined) => void = () => {}
    const onSubmit = vi.fn(() => new Promise<string | undefined>((resolve) => { finish = resolve }))
    const { dialog } = mount({ onSubmit, initial: { ...draft, name: 'Scout' } })
    fireEvent.click(within(dialog).getByRole('button', { name: en['editor.create'] }))
    const saving = await within(dialog).findByRole('button', { name: en['editor.saving'] }) as HTMLButtonElement
    expect(saving.disabled).toBe(true)
    fireEvent.submit(dialog.querySelector('form')!)
    expect(onSubmit).toHaveBeenCalledOnce()
    finish('denied')
    expect((await within(dialog).findByRole('alert')).textContent).toBe(en['editor.failed'].replace('{message}', 'denied'))
  })

  it('closes without saving', () => {
    const { dialog, onClose, onSubmit } = mount()
    fireEvent.click(within(dialog).getByRole('button', { name: en['editor.cancel'] }))
    expect(onClose).toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
