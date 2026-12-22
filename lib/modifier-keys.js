export function modifierCartKey(menuItemId, portion, modifierIds = []) {
  const sorted = [...new Set((modifierIds || []).filter(Boolean))].sort().join(",");
  return `${menuItemId}_${String(portion || "full").toLowerCase()}_${sorted}`;
}
