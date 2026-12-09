/** The operation's name, everywhere: it belongs to Association Solident. The caravan's own name field holds the place / edition. */
export const APP_NAME = 'Caravane Solident'

/** Why a patient leaves before the end of the route (one list everywhere, so the export totals add up). */
export const LEAVE_REASONS = ['Parti avant la fin', 'Ne veut pas attendre', 'Refuse de voir le spécialiste', 'Malaise / urgence', 'Autre'] as const

// Starting lists for a new caravan (all editable in Préparation).
export const DEFAULT_READINGS: { label: string; unit: string; kind: 'number' | 'text' | 'pair' }[] = [
  { label: 'Tension artérielle', unit: 'cmHg', kind: 'pair' },
  { label: 'Glycémie capillaire', unit: 'g/L', kind: 'number' },
  { label: 'Poids', unit: 'kg', kind: 'number' },
  { label: 'Taille', unit: 'cm', kind: 'number' },
  { label: 'Température', unit: '°C', kind: 'number' },
  { label: 'Fréquence cardiaque', unit: 'bpm', kind: 'number' },
]

export const DEFAULT_SPECIALTIES: { name: string; room: string; form_type: 'simple' | 'dentiste' | 'opticien'; always_last: boolean }[] = [
  { name: 'Dentisterie', room: 'Salle 1', form_type: 'dentiste', always_last: false },
  { name: 'Pédiatrie', room: 'Salle 2', form_type: 'simple', always_last: false },
  { name: 'Gynécologie', room: 'Salle 3', form_type: 'simple', always_last: false },
  { name: 'Cardiologie', room: 'Salle 4', form_type: 'simple', always_last: false },
  { name: 'Dermatologie', room: 'Salle 5', form_type: 'simple', always_last: false },
  { name: 'ORL', room: 'Salle 6', form_type: 'simple', always_last: false },
  { name: 'Optique / Ophtalmologie', room: 'Salle 7', form_type: 'opticien', always_last: true },
]

export const FORM_TYPE_LABEL = { simple: 'Simple (vu + note)', dentiste: 'Dentiste (actes, dents)', opticien: 'Opticien (acuité, correction)' } as const
export const READING_KIND_LABEL = { number: 'Nombre', pair: 'Paire (ex. 12/8)', text: 'Texte libre' } as const
