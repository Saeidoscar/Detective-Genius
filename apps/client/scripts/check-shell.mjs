#!/usr/bin/env node
/**
 * Static invariants for the native shell (M5).
 *
 * These are the rules that are cheap to check without a device and expensive to
 * discover in production: the package identity (must never collide with V1),
 * the cleartext policy (the shell's one job depends on it), and the absence of
 * committed signing material (SEC-01, not repeated).
 *
 * This cannot replace a device run. It is the part that can be asserted in a
 * normal CI job in two seconds.
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(root, p), 'utf8')

const V2_ID = 'com.detectivegenius.online'
const V1_ID = 'com.detectivegenius'
const failures = []
const checks = []

function check(name, fn) {
  try {
    const detail = fn()
    checks.push({ name, ok: true, detail })
  } catch (error) {
    failures.push({ name, message: error.message })
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

check('capacitor appId is the V2 package', () => {
  const cfg = read('capacitor.config.ts')
  assert(cfg.includes(`appId: '${V2_ID}'`), `expected appId '${V2_ID}'`)
  return V2_ID
})

check('gradle applicationId matches and never collides with V1', () => {
  const gradle = read('android/app/build.gradle')
  const match = gradle.match(/applicationId\s+"([^"]+)"/)
  assert(match, 'no applicationId found in android/app/build.gradle')
  const id = match[1]
  assert(id === V2_ID, `applicationId is '${id}', expected '${V2_ID}'`)
  assert(id !== V1_ID, 'applicationId equals the V1 package — it must install side by side')
  return id
})

check('namespace matches the applicationId', () => {
  const gradle = read('android/app/build.gradle')
  const match = gradle.match(/namespace\s+"([^"]+)"/)
  assert(match && match[1] === V2_ID, `namespace is '${match?.[1]}'`)
  return V2_ID
})

check('cleartext is granted by network security config, not a manifest flag', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml')
  assert(!/android:usesCleartextTraffic\s*=/.test(manifest), 'usesCleartextTraffic must not be set; the policy lives in network_security_config.xml')
  assert(manifest.includes('android:networkSecurityConfig="@xml/network_security_config"'), 'manifest does not reference the network security config')

  const nsc = read('android/app/src/main/res/xml/network_security_config.xml')
  assert(/<base-config[^>]*cleartextTrafficPermitted="true"/.test(nsc), 'cleartext is not permitted: the shell could not reach an HTTP online server')
  assert(nsc.includes('Why cleartext is permitted'), 'the cleartext grant is undocumented — it must justify itself in place')
  return 'base-config cleartext, documented'
})

check('WebView origin is http so its own mixed-content rule does not apply', () => {
  const cfg = read('capacitor.config.ts')
  assert(cfg.includes("androidScheme: 'http'"), "androidScheme must be 'http' for ADR-0009")
  assert(cfg.includes('allowMixedContent: false'), 'allowMixedContent must stay false; the origin is the fix, not a relaxed WebView')
  return "androidScheme: 'http'"
})

check('no signing material is committed', () => {
  const offenders = []
  const walk = (dir) => {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'build' || entry.name === '.gradle' || entry.name === 'dist') continue
      const rel = `${dir}/${entry.name}`
      if (entry.isDirectory()) walk(rel)
      else if (/\.(jks|keystore|p12|pfx)$/i.test(entry.name)) offenders.push(rel)
    }
  }
  walk('android')
  walk('.')
  assert(offenders.length === 0, `committed signing files: ${offenders.join(', ')}`)
  return 'none'
})

check('release signing comes from the environment', () => {
  const gradle = read('android/app/build.gradle')
  for (const v of ['DG_UPLOAD_STORE_FILE', 'DG_UPLOAD_STORE_PASSWORD', 'DG_UPLOAD_KEY_ALIAS', 'DG_UPLOAD_KEY_PASSWORD']) {
    assert(gradle.includes(v), `${v} is not read by the build`)
  }
  assert(/storePassword System\.getenv\("DG_UPLOAD_STORE_PASSWORD"\)/.test(gradle), 'store password must come from the environment, never a literal')
  return 'env-driven'
})

check('launcher label is distinguishable from V1', () => {
  const en = read('android/app/src/main/res/values/strings.xml')
  const fa = read('android/app/src/main/res/values-fa/strings.xml')
  assert(/Detective Genius V2/.test(en), 'English label must identify it as V2 next to V1')
  // Text content only: markup, comments and the XML declaration are not labels.
  const faText = fa
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join(' ')
  assert(/[۰-۹]/.test(faText), 'Persian label must stay distinguishable (Persian digits, no Latin)')
  assert(!/[A-Za-z]/.test(faText), `Persian label text contains Latin characters: "${faText}"`)
  return 'V2 / ۲'
})

check('version lineage is V2, not a continuation of V1', () => {
  const gradle = read('android/app/build.gradle')
  assert(/versionName\s+"2\./.test(gradle), 'versionName should start a 2.x lineage')
  return '2.x'
})

for (const c of checks) console.log(`  PASS  ${c.name}${c.detail ? ` — ${c.detail}` : ''}`)
if (failures.length > 0) {
  console.error('')
  for (const f of failures) console.error(`  FAIL  ${f.name}\n        ${f.message}`)
  console.error(`\n${failures.length} shell invariant(s) failed.`)
  process.exit(1)
}
console.log(`\n${checks.length} shell invariants pass.`)
