/**
 * The lab's score rubric as the score table shows it (user ruling
 * 2026-10-17). The Indonesian level texts are the rubric's own words;
 * English is the translation. Level 0 is the same for all.
 */
import { dict } from "../../lib/app";
import type { Tingkat } from "../../lib/nilai-rubrik";

type Teks = Record<Tingkat, string>;

export const RB = dict({
    id: {
        nama: {
            D1: "Perakitan Komponen/Membuat Aplikasi",
            D2: "Pengoperasian Alat/Aplikasi",
            D3: "Diskusi Kelompok",
            D4: "Perancangan Rangkaian/Aplikasi",
            L1: "Jurnal Praktikum",
            L2: "Analisa Hasil Praktikum",
        } as Record<string, string>,
        level: {
            D1: {
                0: "Praktikan tidak mengikuti praktikum",
                45: "Praktikan tidak terlibat dalam perakitan komponen",
                65: "Praktikan ikut pembuatan komponen tetapi membuat praktikum tidak kondusif",
                80: "Praktikan ikut pembuatan komponen tetapi tidak paham",
                90: "Praktikan ikut pembuatan komponen dan dapat memahaminya",
            },
            D2: {
                0: "Praktikan tidak mengikuti praktikum",
                45: "Praktikan tidak terlibat dalam pengoperasian alat/aplikasi",
                65: "Praktikan tidak dapat mengoperasikan alat/aplikasi dengan baik dan tidak terlibat secara aktif.",
                80: "Praktikan dapat mengoperasikan alat/aplikasi namun tidak terlibat secara aktif.",
                90: "Praktikan terlibat secara aktif dalam pengoperasian alat/aplikasi dan dapat mengoperasikannya dengan baik.",
            },
            D3: {
                0: "Praktikan tidak mengikuti praktikum",
                45: "Praktikan tidak terlibat dalam diskusi kelompok serta membuat ruangan tidak kondusif",
                65: "Praktikan berdiskusi satu sama lain mengenai hal-hal di luar materi yang sedang dibahas",
                80: "Praktikan tidak mendiskusikan materi yang sedang dipelajari dengan asisten atau praktikan lainnya",
                90: "Praktikan berdiskusi mengenai materi yang dipelajari baik dengan asisten maupun antar sesama praktikan",
            },
            D4: {
                0: "Praktikan tidak mengikuti praktikum",
                45: "Praktikan tidak dapat membuat rangkaian/aplikasi",
                65: "Praktikan tidak dapat membuat rangkaian/aplikasi, namun terlibat secara aktif",
                80: "Praktikan dapat rangkaian/aplikasi namun kurang aktif",
                90: "Praktikan terlibat secara aktif dalam membuat rangkaian/aplikasi secara menyeluruh",
            },
            L2: {
                0: "Praktikan tidak mengikuti praktikum",
                45: "Praktikan tidak dapat mengerjakan Tugas Analisa yang telah diberikan",
                65: "Praktikan mengerjakan Tugas Analisa dengan bantuan teman",
                80: "Praktikan mengerjakan Tugas Analisa dengan mandiri walaupun masih terdapat kesalahan pada jawabannya",
                90: "Praktikan mengerjakan Tugas Analisa dengan mandiri dan pengerjaannya sesuai yang diharapkan",
            },
        } as Record<string, Teks>,
        levelHint: "Ketik 0, 4, 6, 8 atau 9 untuk memilih level 0, 45, 65, 80 atau 90.",
        auto: "Otomatis",
        range: "Nilai tidak sesuai rubrik. D1 sampai D4 dan L2: 0, 45, 65, 80 atau 90. L1: 0 sampai 90. TA dan TP: 0 sampai 100.",
    },
    en: {
        nama: {
            D1: "Assembling Components and Building the App",
            D2: "Operating Tools and Apps",
            D3: "Group Discussion",
            D4: "Designing the Circuit or App",
            L1: "Lab Journal",
            L2: "Lab Results Analysis",
        } as Record<string, string>,
        level: {
            D1: {
                0: "The student did not take part in the practicum",
                45: "The student was not involved in assembling components",
                65: "The student helped build the components but made the practicum disruptive",
                80: "The student helped build the components but did not understand them",
                90: "The student helped build the components and understood them",
            },
            D2: {
                0: "The student did not take part in the practicum",
                45: "The student was not involved in operating the tools or apps",
                65: "The student could not operate the tools or apps well and was not actively involved.",
                80: "The student could operate the tools or apps but was not actively involved.",
                90: "The student was actively involved in operating the tools or apps and could operate them well.",
            },
            D3: {
                0: "The student did not take part in the practicum",
                45: "The student was not involved in the group discussion and made the room disruptive",
                65: "The student talked with others about things outside the topic being covered",
                80: "The student did not discuss the material being studied with the assistant or other students",
                90: "The student discussed the material being studied, both with the assistant and with other students",
            },
            D4: {
                0: "The student did not take part in the practicum",
                45: "The student could not build the circuit or app",
                65: "The student could not build the circuit or app, but was actively involved",
                80: "The student could build the circuit or app but was less active",
                90: "The student was actively involved in building the whole circuit or app",
            },
            L2: {
                0: "The student did not take part in the practicum",
                45: "The student could not do the analysis task they were given",
                65: "The student did the analysis task with a friend's help",
                80: "The student did the analysis task on their own, though some answers were wrong",
                90: "The student did the analysis task on their own and the work was as expected",
            },
        } as Record<string, Teks>,
        levelHint: "Type 0, 4, 6, 8 or 9 to pick level 0, 45, 65, 80 or 90.",
        auto: "Auto",
        range: "That score does not fit the rubric. D1 to D4 and L2: 0, 45, 65, 80 or 90. L1: 0 to 90. TA and TP: 0 to 100.",
    },
});
