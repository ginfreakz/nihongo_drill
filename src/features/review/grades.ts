import { Rating, type Grade } from '../../srs/scheduler'

export const GRADE_LABEL: Record<Grade, string> = {
  [Rating.Again]: 'Lupa',
  [Rating.Hard]: 'Sulit',
  [Rating.Good]: 'Bisa',
  [Rating.Easy]: 'Mudah',
}

export const GRADE_STYLE: Record<Grade, string> = {
  [Rating.Again]: 'border-red-300 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/40',
  [Rating.Hard]: 'border-amber-300 text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-950/40',
  [Rating.Good]: 'border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40',
  [Rating.Easy]: 'border-sky-300 text-sky-800 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-950/40',
}
