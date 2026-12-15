/** The dialog that creates or edits one assistant: its name, avatar, color, role, and Workspace. */
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Button, Input, Modal } from '@nexcorecode/harness-client-ui-primitives'
import type { PropsLocale } from '@nexcorecode/harness-client-ui-slots'
import type { AssistantColor } from '../types.ts'
import type { NS } from './locales.ts'
import { ASSISTANT_COLORS, avatarMark, type AssistantDraft } from './roster.ts'
import { AssistantAvatar } from './AssistantAvatar.tsx'
import css from './AssistantsPage.module.css'

/** One Workspace the assistant can run in. */
export interface WorkspaceChoice {
  /** Workspace identity. */
  readonly id: string
  /** Its user-visible title. */
  readonly title: string
}

/** Props of the editor dialog. */
export interface AssistantEditorProps extends Pick<PropsLocale<typeof NS>, 't'> {
  /** `create` for a new assistant, `edit` for a saved one. */
  readonly mode: 'create' | 'edit'
  /** The values the form opens with. */
  readonly initial: AssistantDraft
  /** Workspaces to choose from, most recently used first. */
  readonly workspaces: readonly WorkspaceChoice[]
  /** Save the values; resolves to a shown failure, or undefined once saved. */
  readonly onSubmit: (draft: AssistantDraft) => Promise<string | undefined>
  /** Close without saving. */
  readonly onClose: () => void
}

/**
 * Render the editor; the page mounts it while it is open, so each opening starts from `initial`.
 * @param props - the mode, starting values, Workspace choices, and handlers.
 * @returns the dialog.
 */
export function AssistantEditor({ mode, initial, workspaces, onSubmit, onClose, t }: AssistantEditorProps): ReactNode {
  const [draft, setDraft] = useState<AssistantDraft>(initial)
  const [checked, setChecked] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | undefined>(undefined)
  const id = useId()
  const nameMissing = draft.name.trim() === ''
  const workspaceMissing = !workspaces.some(workspace => workspace.id === draft.workspaceId)
  const set = <K extends keyof AssistantDraft>(key: K, value: AssistantDraft[K]): void => {
    setDraft(current => ({ ...current, [key]: value }))
  }
  const submit = async (event?: FormEvent): Promise<void> => {
    event?.preventDefault()
    setChecked(true)
    if (nameMissing || workspaceMissing || saving) return
    setSaving(true)
    setFailure(undefined)
    const failed = await onSubmit(draft)
    setSaving(false)
    setFailure(failed)
  }
  const formId = `${id}-form`
  return (
    <Modal
      open
      onClose={onClose}
      title={t(mode === 'create' ? 'editor.createTitle' : 'editor.editTitle')}
      closeLabel={t('editor.close')}
      footer={(
        <>
          <Button variant="ghost" onClick={onClose}>{t('editor.cancel')}</Button>
          <Button variant="primary" type="submit" form={formId} disabled={saving}>
            {saving ? t('editor.saving') : t(mode === 'create' ? 'editor.create' : 'editor.save')}
          </Button>
        </>
      )}
    >
      <form id={formId} className={css.form} onSubmit={(event) => { void submit(event) }} noValidate>
        <div className={css.identity}>
          <AssistantAvatar mark={avatarMark(draft)} color={draft.color} size="large" />
          <div className={css.field}>
            <label className={css.label} htmlFor={`${id}-name`}>{t('editor.name')}</label>
            <Input
              id={`${id}-name`}
              value={draft.name}
              autoFocus
              maxLength={60}
              aria-invalid={checked && nameMissing}
              aria-describedby={checked && nameMissing ? `${id}-name-error` : undefined}
              onChange={(event) => { set('name', event.target.value) }}
            />
            {checked && nameMissing && <span id={`${id}-name-error`} className={css.error}>{t('editor.nameRequired')}</span>}
          </div>
        </div>
        <div className={css.formRow}>
          <div className={css.field}>
            <label className={css.label} htmlFor={`${id}-avatar`}>{t('editor.avatar')}</label>
            <Input
              id={`${id}-avatar`}
              className={css.avatarInput as string}
              value={draft.avatar}
              maxLength={16}
              placeholder={avatarMark({ name: draft.name, avatar: '' })}
              aria-describedby={`${id}-avatar-hint`}
              onChange={(event) => { set('avatar', event.target.value) }}
            />
            <span id={`${id}-avatar-hint`} className={css.hint}>{t('editor.avatarHint')}</span>
          </div>
          <div className={css.field}>
            <span className={css.label} id={`${id}-color`}>{t('editor.color')}</span>
            <div className={css.swatches} role="radiogroup" aria-labelledby={`${id}-color`}>
              {ASSISTANT_COLORS.map((color: AssistantColor) => (
                <button
                  key={color}
                  type="button"
                  role="radio"
                  aria-checked={draft.color === color}
                  aria-label={t(`editor.color.${color}`)}
                  className={css.swatch}
                  data-color={color}
                  onClick={() => { set('color', color) }}
                />
              ))}
            </div>
          </div>
        </div>
        <div className={css.field}>
          <label className={css.label} htmlFor={`${id}-role`}>{t('editor.role')}</label>
          <textarea
            id={`${id}-role`}
            className={css.role}
            value={draft.role}
            placeholder={t('editor.rolePlaceholder')}
            onChange={(event) => { set('role', event.target.value) }}
          />
          <span className={css.hint}>{t(mode === 'create' ? 'editor.createNote' : 'editor.editNote')}</span>
        </div>
        <div className={css.field}>
          <label className={css.label} htmlFor={`${id}-workspace`}>{t('editor.workspace')}</label>
          {workspaces.length === 0
            ? <span className={css.error}>{t('editor.noWorkspace')}</span>
            : (
              <select
                id={`${id}-workspace`}
                className={css.select}
                value={workspaceMissing ? '' : draft.workspaceId}
                aria-invalid={checked && workspaceMissing}
                onChange={(event) => { set('workspaceId', event.target.value) }}
              >
                {workspaceMissing && <option value="" disabled>{t('editor.workspaceRequired')}</option>}
                {workspaces.map(workspace => <option key={workspace.id} value={workspace.id}>{workspace.title}</option>)}
              </select>
            )}
          {checked && workspaceMissing && workspaces.length > 0
            && <span className={css.error}>{t('editor.workspaceRequired')}</span>}
        </div>
        {failure !== undefined && <p className={css.error} role="alert">{t('editor.failed', { message: failure })}</p>}
      </form>
    </Modal>
  )
}
