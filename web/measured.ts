import results from '../bench/results.json' with { type: 'json' }
import type { Table } from '../bench/score.ts'

const measured: { explore: Table; holdout: Table } = results
export default measured
