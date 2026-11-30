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

/**
 * @brief Gets how an extension was installed from the extensions.json written by VS Code in the extensions folder
 * (not part of the API: "gallery" for the Marketplace or Open VSX, "vsix" for a .vsix file)
 *
 * @param extensionsJson The content of extensions.json
 * @param folderName The name of the folder of the installed extension (e.g. "excubitor.vhdl-vxs-1.3.0")
 * @param id The ID of the extension (e.g. "excubitor.vhdl-vxs")
 *
 * @returns The source or null if the extension isn't listed or the file can't be read
 */
export function getInstallSource(extensionsJson: string, folderName: string, id: string): string | null {
    type Entry = { identifier?: { id?: string }; relativeLocation?: string; metadata?: { source?: string } };

    let entries: unknown;
    try { entries = JSON.parse(extensionsJson); }
    catch { return null; }
    if (!Array.isArray(entries)) { return null; }

    const list: Entry[] = entries.filter((entry): entry is Entry => typeof entry === 'object' && entry !== null);
    const entry: Entry | undefined = list.find(entry => entry.relativeLocation === folderName)
        ?? list.find(entry => entry.identifier?.id?.toLowerCase() === id.toLowerCase());

    const source: unknown = entry?.metadata?.source;
    return typeof source === 'string' ? source : null;
}
