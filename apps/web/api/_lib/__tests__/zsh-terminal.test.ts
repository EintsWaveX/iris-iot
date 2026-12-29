import { describe, expect, it } from "vitest";
import { uraiPerintah } from "../zsh-terminal";

describe("the terminal's fixed list", () => {
  it.each([
    ["help", { p: "help" }],
    ["  db   tables ", { p: "db tables" }],
    ["db q SELECT nim,  nama FROM asisten", { p: "db q", sql: "SELECT nim,  nama FROM asisten" }],
    [
      "db q with a as (select 1) select * from a",
      { p: "db q", sql: "with a as (select 1) select * from a" },
    ],
    ["user find budi s", { p: "user find", cari: "budi s" }],
    ["user reset wAS", { p: "user reset", kode: "WAS" }],
    ["flag robot_seelabs on", { p: "flag", nama: "ROBOT_SEELABS", nyala: true }],
    ["flag ROBOT_SEELABS off", { p: "flag", nama: "ROBOT_SEELABS", nyala: false }],
    ["backup now", { p: "backup now" }],
    ["log tail", { p: "log tail" }],
  ])("%s", (teks, hasil) => expect(uraiPerintah(teks)).toEqual(hasil));
  it.each([
    "",
    "ls",
    "rm -rf /",
    "help; ls",
    "help && ls",
    "db",
    "db drop",
    "db q",
    "db q delete from asisten",
    "db q update asisten set nama='x'",
    "db q insert into a values (1)",
    "db q drop table a",
    "db tables; ls",
    "user reset",
    "user reset WAS; ls",
    "user reset $(id)",
    "user find",
    "flag",
    "flag X",
    "flag X on now",
    "flag X yes",
    "flag a.b on",
    "backup",
    "backup now x",
    "backup now; id",
    "log tail -f /etc/passwd",
    "eval 1",
    "node -e 1",
    "`id`",
    "constructor",
    "__proto__",
    "toString",
  ])("refuses %j", (teks) => expect(uraiPerintah(teks)).toHaveProperty("galat"));
});
