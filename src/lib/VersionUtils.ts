/**
 * @brief A release of the extension on Forgejo (only the used fields of the API response)
 */
export interface ForgejoRelease {
    tag_name: string;
    html_url: string;
    draft: boolean;
    prerelease: boolean;
    assets: { name: string; browser_download_url: string }[];
}

/**
 * @brief Splits a version (e.g. "1.2.0" or "v1.2.0") into its numeric parts
 *
 * @param version The version
 *
 * @returns The numeric parts or null if the version isn't of the form major.minor.patch
 */
export function parseVersion(version: string): number[] | null {
    const match: RegExpMatchArray | null = version.trim().match(/^v?(\d+)\.(\d+)\.(\d+)$/);
    return match === null ? null : match.slice(1).map(Number);
}

/**
 * @brief Checks if a version is newer than another version
 *
 * @param candidate The version that might be newer
 * @param current The current version
 *
 * @returns True if candidate is newer than current, false if not or if one of the versions is invalid
 */
export function isNewerVersion(candidate: string, current: string): boolean {
    const a: number[] | null = parseVersion(candidate);
    const b: number[] | null = parseVersion(current);
    if (a === null || b === null) { return false; }

    for (let i = 0; i < 3; i++) {
        if (a[i] !== b[i]) { return a[i] > b[i]; }
    }
    return false;
}

/**
 * @brief Gets the download URL of the .vsix package of a release
 *
 * @param release The release
 *
 * @returns The URL or null if the release has no .vsix package or isn't published
 */
export function getVsixUrl(release: ForgejoRelease): string | null {
    if (release.draft || release.prerelease) { return null; }

    const asset = release.assets.find(asset => asset.name.toLowerCase().endsWith('.vsix'));
    return asset === undefined ? null : asset.browser_download_url;
}
