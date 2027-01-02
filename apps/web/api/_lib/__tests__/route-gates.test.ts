/**
 * Who may ask what: every action of a route's table with its methods and its gate. Change a line here only when the
 * right itself is meant to change. `assistant` alone means the handler checks the finer right itself.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/** action: GET gate | POST gate, with its argument in brackets; "-" when the method is refused. */
const GATES: Record<string, string> = {
    session: `
now: signedIn | -
akses: openModules | assistant[jadwal]
jurnal: anyone | -
lab: anyone | -
brief: anyone | assistant
aliran: anyone | -
telemetry: signedIn | group
tangkapan: signedIn | group
cermin: assistant | group
perburuan: group[read] | control[module4]
bangun: - | signedIn
bangun-status: signedIn | -
bangun-berkas: signedIn | -
unggah-catat: - | signedIn
feedback: assistant | student
mine: student | -
results: results | -
current: assistant | -
waspada: assistant | -
end: - | control
durasi: - | control
siarkan: - | control
ubah: - | control
catatan: - | control[named]
cancel: - | control[named]
lanjutkan: - | control[named]
kit: - | assistant
panggil: - | assistant
assignment: assistant | assistant
hadir: assistant | assistant
nilai: assistant | assistant
jaringan: assistant | assistant[own]
beacons: assistant | assistant[own]
tokenpapan: assistant | -
beranda: assistant | -
jendela: - | assistant
schedule: assistant | assistant
penugasan: assistant | assistant
rosterslot: assistant | assistant
praktikan: assistant | assistant
susulan: assistant | assistant
tot: assistant | assistant[jadwal]
laporan: assistant | -
riwayat: assistant | -
rekap: assistant | assistant
dokumen: assistant | assistant
kejadian: assistant | assistant
audit: assistant[audit] | -
final: assistant | assistant[jadwal]
retensi: assistant | assistant
seelabs: assistant | assistant
robot: assistant | assistant
gerbang: assistant | assistant
asisten: assistant | -
tim: assistant | assistant
hadirku: assistant | assistant
hadirrekap: assistant | -
bayar: assistant | assistant
abaikan: assistant | assistant`,
    tp: `
detak: - | anyone
berkas: signedIn | -
kalender: signedIn | -
saya: student | -
tiket: - | student
unggah: - | student
modul: assistant | -
kelompok: assistant | -
praktikan: assistant | -
praktikum: assistant | -
hitung: assistant | -
nilai: - | assistant
tanda: - | assistant
telat: - | assistant
pegang: - | assistant
kumpul: assistant | -
jejak: assistant | -
perpanjang: - | assistant
perpanjang-semua: - | assistant
jendela: - | assistant
kecuali: - | assistant
paket: assistant | assistant
pilih: - | assistant
bawaan: - | assistant
pengaturan: assistant | -
kuis-aturan: - | assistant
kuis-soal: assistant | assistant
kabar: assistant | assistant
kabar-hapus: - | assistant
kabar-oto: - | assistant`,
    modul: `
kode: anyone | -
draft: group[read] | -
unduh: group[read] | -
cek: - | group[write]
kunci: assistant | -
blank: assistant | -
matriks: assistant | -
kode-edit: assistant | -
kode-simpan: - | assistant
kode-terbit: - | assistant
kode-buang: - | assistant
kode-pulihkan: - | assistant`,
    presentasi: `
pin: anyone | -
pin-grup: signedIn | signedIn
skema-bawaan: signedIn | -
slides: signedIn | -
schematics: signedIn | -
slides-list: assistant | -
schematic-list: assistant | -
lampiran-unggah: - | assistant
slides-unggah: - | assistant[jadwal]
slides-save: - | assistant[jadwal]
slides-link: - | assistant[jadwal]
slides-assign: - | assistant[jadwal]
slides-delete: - | assistant[jadwal]
schematic-unggah: - | assistant[jadwal]
schematic-save: - | assistant[jadwal]
schematic-link: - | assistant[jadwal]
schematic-activate: - | assistant[jadwal]
schematic-default: - | assistant[jadwal]
schematic-delete: - | assistant[jadwal]
pin-simpan: - | assistant[jadwal]`,
    recruitment: `
banner: anyone | -
edition: anyone | -
calendar: calendar | -
account: anyone | -
account-signin: - | signIn
account-signout: - | anyone
berkas: candidateOrAssistant | -
slots: candidateOrAssistant | -
me: candidate | -
envelopes: candidate | -
ticket: - | candidate
apply: - | candidate
document: - | candidate
withdraw: - | candidate
envelope-open: - | candidate
attend: - | candidate
slot-pick: - | candidate
slot-change: - | candidate
candidates: assistant | -
candidate: assistant | -
committee: assistant | -
results: assistant | -
cutting-detail: assistant | -
qr-events: assistant | -
qr-token: assistant | -
qr-recent: assistant | -
attendance: assistant | -
settings: assistant | -
rights-config: assistant | -
propose: - | whileOpen
lock: - | whileOpen
unlock: - | whileOpen
attend-manual: - | whileOpen
qr-test-reset: - | whileOpen
slot-decide: - | whileOpen
slot-set: - | whileOpen
slot-autofill: - | whileOpen
review: - | whileOpen
event-save: - | whileOpen
event-move: - | whileOpen
event-delete: - | whileOpen
seat: - | whileOpen
unseat: - | whileOpen
setting-save: - | saveSetting
setting-reset: - | saveSetting
account-codes: - | whileOpen
candidate-add: - | whileOpen
candidate-delete: - | whileOpen
candidate-note: - | whileOpen
candidate-meta: - | whileOpen
candidate-document-delete: - | whileOpen
candidate-ticket: - | whileOpen
candidate-document: - | whileOpen
visibility: - | whileOpen[live]
account-reset: - | whileOpen[live]
account-unlock: - | whileOpen[live]
rights-save: - | whileOpen[live]
rights-reset: - | whileOpen[live]`,
};

const gate = (entry: string, method: string) => {
    const m = new RegExp(`${method}: (\\w+)(?:\\((?:\\(.*?\\) => )?\\w+(?:\\([^)]*\\))?(?:, "(\\w+)")?\\))?`).exec(
        entry,
    );
    return m ? m[1] + (m[2] ? `[${m[2]}]` : "") : "-";
};

describe("the gate of every action", () => {
    for (const [route, gates] of Object.entries(GATES))
        it(`/api/${route}`, () => {
            const source = readFileSync(resolve(__dirname, "../..", route, "[aksi].ts"), "utf8");
            const from = source.indexOf("const ACTIONS: Actions = {");
            const table = source.slice(from, source.indexOf("\n};", from));
            const found = [...table.matchAll(/^ {4}"?([a-z0-9-]+)"?: \{(.*?)\},$/gms)].map(
                ([, name, entry]) => `${name}: ${gate(entry, "GET")} | ${gate(entry, "POST")}`,
            );
            expect(found.sort()).toEqual(gates.trim().split("\n").sort());
        });
});
