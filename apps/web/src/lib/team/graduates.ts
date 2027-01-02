/** Which Asisten are in their last year on campus, told from the NIM: its digits 6 and 7 are the year of entry. */
import { hariIniWib } from "../schedule/timetable.js";
import { sudahPergi } from "./assistant-code.js";

/** Telkom University exists since 2013: an earlier year is a made-up NIM, such as a practice account's. */
const FIRST_YEAR = 2013;
/** A new academic year starts in August. */
const FIRST_MONTH = 8;

export function entryYear(nim: string): number | null {
    const year = 2000 + Number(/^\d{5}(\d\d)/.exec(nim)?.[1]);
    return year >= FIRST_YEAR ? year : null;
}

/** The year on campus somebody is in at `at`, 1 for a new student. */
export function studyYear(nim: string, at: Date): number | null {
    const entry = entryYear(nim);
    if (entry === null) return null;
    const [year, month] = hariIniWib(+at).split("-").map(Number);
    return year - entry + (month >= FIRST_MONTH ? 1 : 0);
}

/** Who is still here in year `lastYear` or later; nobody when that is 0. */
export const graduates = <T extends { nim: string; status: string }>(
    people: readonly T[],
    at: Date,
    lastYear: number,
) => (lastYear ? people.filter((p) => !sudahPergi(p.status) && (studyYear(p.nim, at) ?? 0) >= lastYear) : []);
