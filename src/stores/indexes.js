import { LocalStorage } from "quasar";

const separator = "__££__";
const indexSuffix = separator + "image_ocr_search1";
export const selectedIndexKey =
  "current_uuid" + separator + "image_ocr_search2";

export function getSavedIndexes() {
  return Object.entries(LocalStorage.getAll())
    .filter(([key]) => key.endsWith(indexSuffix))
    .map(([key, value]) => {
      const uuid = key.slice(0, -indexSuffix.length);
      if (typeof value !== "string") return { ...value, uuid };
      const [legacyPaths, name, date] = value.split(separator);
      return { uuid, name: name?.trim() || uuid, date, legacyPaths };
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

export function saveIndex({ uuid, ...index }) {
  LocalStorage.set(uuid + indexSuffix, index);
}

export function removeIndex(uuid) {
  LocalStorage.remove(uuid + indexSuffix);
}

export async function getIndexFolders(index) {
  if (index.folders) return index.folders;
  const rows = await window.indexedDb.pathsIndexed
    .where("uuid")
    .equals(index.uuid)
    .toArray();
  const knownFolders = [
    ...new Set(
      rows.map(({ img_path }) => {
        const separatorIndex = img_path.startsWith("/")
          ? img_path.lastIndexOf("/")
          : Math.max(img_path.lastIndexOf("/"), img_path.lastIndexOf("\\"));
        return img_path
          .slice(0, separatorIndex + 1)
          .replace(/(.+)[\\/]$/, "$1");
      })
    ),
  ].sort((a, b) => b.length - a.length);
  // Old indexes joined the folder paths with commas. Recognize known
  // folder names first so a comma inside one of those paths is preserved.
  const result = [];
  let remaining = index.legacyPaths;
  while (remaining) {
    const folder =
      knownFolders.find(
        (path) => remaining === path || remaining.startsWith(path + ",")
      ) ?? remaining.split(/,(?=\/|[a-z]:[\\/]|\\\\)/i)[0];
    result.push(folder);
    remaining = remaining.slice(folder.length + 1);
  }
  return result;
}
