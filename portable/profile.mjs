// Additional Node preload for the browser test bundles only. Runs before any
// application import reads the home directory or initializes the model store.
import {lstatSync, mkdirSync, readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {isAbsolute, join} from 'node:path'

const {version} = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
if (!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(version) || !isAbsolute(homedir())) {
  throw Error('Profil portable invalide. Invalid portable profile.')
}
const profile = join(homedir(), '.oscar-ia-portable-' + version)
try { mkdirSync(profile, {mode:0o700}) }
catch (error) { if (error.code !== 'EEXIST') throw error }
if (!lstatSync(profile).isDirectory()) throw Error('Profil portable indisponible. Portable profile unavailable.')
process.env.HOME = process.env.USERPROFILE = profile
process.env.OSCAR_HOME = join(profile, '.oscar-ia')
if (homedir() !== profile) throw Error('Profil non isolé. Profile isolation failed.')
