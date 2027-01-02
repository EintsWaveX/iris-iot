/**
 * The site's version: the footer, "Yang baru" and the Upgrade card all name it. The upgrade job reads this line out of
 * each commit (deploy/upgrade-job.mjs), so it stays one plain string.
 *
 * Raise it with every release: the last number for fixes, the middle one for something new, the first for a new IRIS.
 */
export const VERSION = "2.4.0";
