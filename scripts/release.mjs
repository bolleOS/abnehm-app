#!/usr/bin/env node
/**
 * Veröffentlicht eine neue Version als GitHub-Release, das die App selbst findet und einspielt.
 *
 *   npm run release -- "Neue Statistik" "Scanner schneller"          → Web-Update (ohne neue APK)
 *   npm run release -- --native "Neues Plugin für XY"                → braucht neue APK (z. B. neue Plugins)
 *   Optionen: --minor / --major (sonst wird die letzte Stelle erhöht), --version=x.y.z, --dry (nichts hochladen)
 */
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = 'bolleOS/abnehm-app'
const args = process.argv.slice(2)
const flag = (f) => args.includes(f)
const notes = args.filter((a) => !a.startsWith('--'))
const native = flag('--native')
const dry = flag('--dry')

const sh = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts })
const root = fileURLToPath(new URL('..', import.meta.url))
process.chdir(root)

// 1) Version erhöhen
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const [maj, min, pat] = pkg.version.split('.').map(Number)
const forced = args.find((a) => a.startsWith('--version='))?.split('=')[1]
const version = forced ? forced : flag('--major') ? `${maj + 1}.0.0` : flag('--minor') ? `${maj}.${min + 1}.0` : `${maj}.${min}.${pat + 1}`
pkg.version = version
writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n')

let gradle = readFileSync('android/app/build.gradle', 'utf8')
let build = Number(gradle.match(/versionCode\s+(\d+)/)[1])
if (native) build++
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${build}`).replace(/versionName\s+"[^"]*"/, `versionName "${version}"`)
writeFileSync('android/app/build.gradle', gradle)
console.log(`\n▶ Version ${version} (Build ${build})${native ? ' – mit neuer APK' : ''}\n`)

// 2) Web bauen + Bundle zippen
sh('npm run build')
rmSync('release', { recursive: true, force: true })
mkdirSync('release')
sh(`cd dist && zip -qr ../release/bundle-${version}.zip .`)

// 3) APK bauen (immer, damit Neuinstallationen die aktuelle Version bekommen)
const javaHome = process.env.JAVA_HOME || join(homedir(), '.jdks/jdk-21.0.13.1+2/Contents/Home')
sh('npx cap sync android')
sh('./gradlew assembleRelease -q', { cwd: 'android', env: { ...process.env, JAVA_HOME: javaHome } })
const apk = 'android/app/build/outputs/apk/release/app-release.apk'
if (!existsSync(apk)) throw new Error('APK nicht gefunden')
copyFileSync(apk, 'release/Abnehm-App.apk')
copyFileSync(apk, 'Abnehm-App.apk')

// 4) Manifest
const base = `https://github.com/${REPO}/releases/download/v${version}`
const manifest = {
  version,
  build,
  date: new Date().toISOString(),
  notes: notes.length ? notes : ['Verbesserungen und Fehlerbehebungen'],
  bundle: `${base}/bundle-${version}.zip`,
  checksum: createHash('sha256').update(readFileSync(`release/bundle-${version}.zip`)).digest('hex'),
  apk: `${base}/Abnehm-App.apk`,
}
writeFileSync('release/update.json', JSON.stringify(manifest, null, 2))
console.log('\n', manifest)

if (dry) {
  console.log('\n--dry: nichts veröffentlicht. Dateien liegen in ./release')
  process.exit(0)
}

// 5) Commit, Tag, Release
sh('git add -A')
try { execSync('git diff --cached --quiet') } catch { sh(`git commit -q -m "Release v${version}" -m "${manifest.notes.join('\n').replace(/"/g, "'")}"`) }
sh(`git tag v${version}`)
sh('git push -q origin HEAD --tags')
const notesMd = manifest.notes.map((n) => `- ${n}`).join('\n')
sh(`gh release create v${version} release/update.json release/bundle-${version}.zip release/Abnehm-App.apk --repo ${REPO} --title "v${version}" --notes-file -`, { input: notesMd, stdio: ['pipe', 'inherit', 'inherit'] })
console.log(`\n✅ v${version} veröffentlicht. Die App lädt das Update beim nächsten Start.`)
