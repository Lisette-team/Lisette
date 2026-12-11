export function displayNames(linked: { name: string }[], metadata: string[]): string[] {
  return linked.length ? linked.map((person) => person.name) : metadata;
}
