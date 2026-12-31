import type { GameEvent, Person, World } from './model';

export type TreeView = 'family' | 'blood' | 'power' | 'relations';
type LinkKind = 'parent' | 'guardian' | 'partner';
export interface Link { from: number; to: number; kind: LinkKind }
export interface Kin {
  person: Person;
  links: Link[];
  /** 本族的支系和职分对外人不公开。 */
  insider: boolean;
  /** 看过本人、族谱或讣告才写确切生卒。 */
  dated: boolean;
}
export type Register = Map<number, Kin>;

export const otherEnd = (link: Link, id: number): number => link.from === id ? link.to : link.from;
export const kinName = (link: Link, id: number): string => {
  if (link.kind === 'partner') return '伴侣';
  if (link.kind === 'guardian') return link.to === id ? '监护人' : '受监护人';
  return link.to === id ? '父母' : '子女';
};

/**
 * 先定可见的事实，再查人、排世系。看见或听说过某个人，不等于知道这一家的亲缘。
 * 本族名册、原有的上下两代近亲、自己的监护与婚姻，以及见诸编年史的事实可以入谱。
 * 不能从孩子反推婚姻，也不能沿外族亲属继续抄录外族的族谱。
 */
export function familyRegister(world: World, events: readonly GameEvent[], all: boolean, sees: (person: Person) => boolean) {
  const { people, player } = world;
  const me = player.id === null ? null : people[player.id];
  const open = all || me === null;
  const inside = (p: Person): boolean => open || (me?.clan !== null && p.clan === me?.clan);
  const known = new Set<number>();
  const dated = new Set<number>();
  const register: Register = new Map();
  const links: Link[] = [];
  const recorded = new Set<string>();
  function add(from: number, to: number, kind: LinkKind): void {
    if (from === to || !people[from] || !people[to]) return;
    const key = `${kind}:${from}:${to}`;
    if (recorded.has(key)) return;
    recorded.add(key);
    known.add(from);
    known.add(to);
    links.push({ from, to, kind });
  }

  const memories = new Set(me?.memories.map((memory) => memory.event));
  const history: GameEvent[] = [];
  const unions = new Map<string, number>();
  const union = (a: number, b: number) => `${Math.min(a, b)}:${Math.max(a, b)}`;
  for (const event of events) {
    // 本族族长的更替入本族谱。外族的私事仍遵循编年史与本人记忆。
    const succession = me?.clan != null && event.data.clan === me.clan
      && (event.type === 'clan_leader' || event.type === 'clan_vote' || (event.type === 'clan_forced' && event.data.won === true))
      && event.who.every((id) => people[id]?.clan === me.clan);
    if (!open && !succession && event.weight < 3 && !event.who.includes(me!.id) && !memories.has(event.id)) continue;
    history.push(event);
    for (const id of event.who) known.add(id);
    const [id, ...others] = event.who;
    if (event.type === 'couple_formed') unions.set(union(id, others[0]), event.month);
    if (event.type === 'couple_ended') unions.delete(union(id, others[0]));
    if (event.type === 'death') dated.add(id);
    if (event.type === 'birth') for (const parent of others) add(parent, id, 'parent');
    if (event.type === 'taken_in') add(others[0], id, 'guardian');
  }

  const teachers = new Set<number>();
  const pupils = new Set<number>();
  if (me !== null) {
    known.add(me.id);
    if (player.heir !== null) known.add(player.heir);
    for (const belief of me.beliefs) {
      if (belief.topic === 'alive' || belief.topic === 'location') known.add(Number(belief.subject));
    }
    for (const pair of world.mentors) {
      const [teacher, pupil] = pair.split('>').map(Number);
      if (teacher === me.id) pupils.add(pupil);
      if (pupil === me.id) teachers.add(teacher);
    }
    for (const { mentor, pupil } of world.bonds ?? []) {
      if (mentor === me.id) pupils.add(pupil);
      if (pupil === me.id) teachers.add(mentor);
    }
    for (const id of [...teachers, ...pupils]) known.add(id);
  }

  const children = new Set(people.filter((p) => me && p.parents.includes(me.id)).map((p) => p.id));
  for (const person of people) {
    const { id } = person;
    if (inside(person) || sees(person)) {
      known.add(id);
      dated.add(id);
    }
    for (const parent of person.parents) {
      if (!people[parent]) continue;
      if ((inside(person) && inside(people[parent])) || id === me?.id || parent === me?.id
        || me?.parents.includes(id) || me?.parents.includes(parent) || children.has(parent)) add(parent, id, 'parent');
    }
    for (const keeper of person.guardians) {
      if (!people[keeper]) continue;
      if ((inside(person) && inside(people[keeper])) || id === me?.id || keeper === me?.id) add(keeper, id, 'guardian');
    }
  }
  for (const { a, b, since } of world.couples) {
    const parents = me?.parents.includes(a) && me.parents.includes(b);
    if (a === me?.id || b === me?.id || parents || (inside(people[a]) && inside(people[b])) || unions.get(union(a, b)) === since) add(a, b, 'partner');
  }
  for (const person of people) {
    const { id } = person;
    if (known.has(id)) register.set(id, { person, links: [], insider: inside(person), dated: dated.has(id) });
  }
  for (const link of links) {
    register.get(link.from)!.links.push(link);
    register.get(link.to)!.links.push(link);
  }
  return { register, history, teachers, pupils };
}

export type FamilyBook = ReturnType<typeof familyRegister>;

/** 拒绝联姻的依据也只能来自图上可追溯的亲子与监护记录。 */
export function knownCloseKin(register: Register, a: number, b: number): boolean {
  function ancestors(id: number): Set<number> {
    const known = new Set([id]);
    let layer = [id];
    for (let depth = 0; depth < 2; depth++) {
      layer = layer.flatMap(child => (register.get(child)?.links ?? [])
        .filter(link => link.to === child && link.kind !== 'partner').map(link => link.from));
      for (const parent of layer) known.add(parent);
    }
    return known;
  }
  const left = ancestors(a);
  return [...ancestors(b)].some(id => left.has(id));
}

export function familyRoles(world: World, book: FamilyBook, heirs: readonly Person[]) {
  const { register, history } = book;
  const teacher = world.player.id;
  const successors = new Set((world.bonds ?? []).filter(item => item.mentor === teacher && item.heir).map(item => item.pupil));
  for (const pair of world.mentors) {
    const [mentor, pupil] = pair.split('>').map(Number);
    if (mentor === teacher) successors.add(pupil);
  }
  const roles = new Map<number, string[]>();
  function mark(id: number | null, role: string): void {
    if (id === null || !register.get(id)?.insider) return;
    const titles = roles.get(id) ?? [];
    if (!titles.includes(role)) titles.push(role);
    roles.set(id, titles);
  }
  for (const clan of world.clans) {
    mark(clan.leader, '族长');
    for (const id of clan.elders ?? []) mark(id, '长老');
  }
  for (const branch of world.branches) mark(branch.head, '家督');
  for (const event of history) {
    if (event.type === 'clan_leader' || event.type === 'clan_vote' || event.type === 'clan_founded'
      || (event.type === 'clan_forced' && event.data.won === true)) {
      // 创世时直接任命的族长可能只在卸任时留下记载。
      const changed = event.type === 'clan_forced' || (event.type === 'clan_vote' && event.data.kept === false);
      for (const id of event.who.slice(0, changed ? 2 : 1)) {
        if (!roles.get(id)?.includes('族长') && register.get(id)?.person.clan === event.data.clan) mark(id, '曾任族长');
      }
    }
  }
  // 不从一条未知的外族亲缘反推出接手资格。顺位仍取引擎算出的原顺序。
  const related = new Set<number>();
  if (world.player.id !== null) related.add(world.player.id);
  for (const id of related) {
    for (const link of register.get(id)!.links) if (link.kind === 'parent') related.add(otherEnd(link, id));
  }
  const order = new Map<number, number>();
  heirs.forEach(({ id }, index) => {
    const kin = register.get(id);
    if (kin && (related.has(id) || successors.has(id) || world.player.heir === id || kin.links.some((link) => link.kind === 'guardian' && link.from === world.player.id))) {
      order.set(id, index + 1);
    }
  });
  const next = world.player.heir ?? heirs[0]?.id;
  if (next !== undefined && order.has(next)) roles.set(next, ['接手人', ...roles.get(next) ?? []]);
  return { roles, order };
}

export interface TreeNode { id: number; generation: number; x: number; y: number; relation: string }
export const CARD = { width: 156, height: 92, step: 180, level: 144 };
export const TREE_LIMIT = 60;

// 每次只画焦点附近的几代，点边缘的人可以继续走。名单与查找不限代数。
export function familyLayout(register: Register, focus: number, view: TreeView, folded: ReadonlySet<number>) {
  const positions = new Map<number, TreeNode>();
  const rows = new Map<number, TreeNode[]>();
  const queue: number[] = [];
  // 同一孩子还有第二位父母，折叠一房时不能沿另一条边马上绕回来。
  const tucked = new Set<number>();
  for (const id of folded) for (const link of register.get(id)?.links ?? []) {
    if (link.from === id && (link.kind === 'parent' || (link.kind === 'guardian' && view !== 'blood'))) tucked.add(link.to);
  }
  const blocked = (link: Link): boolean => link.kind !== 'partner' && tucked.has(link.to);
  const allowed = (link: Link): boolean => !blocked(link) && (view !== 'blood' || link.kind === 'parent');
  function place(id: number, generation: number, relation: string): void {
    if (positions.has(id) || positions.size >= TREE_LIMIT || Math.abs(generation) > 3) return;
    const row = rows.get(generation) ?? [];
    const node = { id, generation, x: 0, y: generation * CARD.level, relation };
    row.push(node);
    rows.set(generation, row);
    positions.set(id, node);
    queue.push(id);
  }
  function pair(id: number, generation: number, relation: string): void {
    if (!register.has(id) || positions.has(id)) return;
    place(id, generation, relation);
    const partner = register.get(id)!.links.find((link) => link.kind === 'partner' && allowed(link));
    if (partner) place(otherEnd(partner, id), generation, id === focus ? '伴侣' : '姻亲');
  }
  pair(focus, 0, '所选');
  const relation = new Map<number, string>();
  const direct = register.get(focus)?.links.filter(allowed) ?? [];
  for (const link of direct) {
    if (link.kind !== 'parent') continue;
    const id = otherEnd(link, focus);
    for (const second of register.get(id)!.links) {
      if (!allowed(second) || second.kind !== 'parent') continue;
      const other = otherEnd(second, id);
      if (link.to === focus) relation.set(other, second.from === id ? '手足' : '祖辈');
      else if (second.from === id) relation.set(other, '孙辈');
    }
  }
  for (const link of direct) relation.set(otherEnd(link, focus), kinName(link, focus));
  relation.set(focus, '所选');
  // 先走完一支的亲子和伴侣，再由监护连到下一支。祖辈抚养孙辈不会挤掉中间一代。
  const guardians: { id: number; generation: number; label: string }[] = [];
  let read = 0;
  let pending = 0;
  while (read < queue.length || pending < guardians.length) {
    if (read === queue.length) {
      const next = guardians[pending++];
      pair(next.id, next.generation, next.label);
      continue;
    }
    const id = queue[read++];
    const { generation } = positions.get(id)!;
    for (const link of register.get(id)!.links) {
      if (!allowed(link) || link.kind === 'partner') continue;
      const other = otherEnd(link, id);
      const level = generation + (link.from === id ? 1 : -1);
      if (link.kind === 'guardian') guardians.push({ id: other, generation: level, label: kinName(link, id) });
      else pair(other, level, '亲属');
    }
  }

  // 每代按房分组，伴侣相邻，单人不留空位。
  for (const [generation, row] of [...rows].sort(([a], [b]) => a - b)) {
    const groups: TreeNode[][] = [];
    for (const node of row) {
      const last = groups.at(-1);
      if (last && register.get(node.id)!.links.some((link) => link.kind === 'partner' && allowed(link) && otherEnd(link, node.id) === last[0].id)) last.push(node);
      else groups.push([node]);
    }
    // 同辈各房随上一代的左右顺序排列。同房及伴侣用稳定次序，方向键不会反复跳回。
    let left = -row.length * CARD.step / 2;
    const sorted = groups.map((group) => {
      group.sort((a, b) => a.id - b.id);
      const parents = group.flatMap(({ id }) => register.get(id)!.links.filter((link) =>
        link.kind === 'parent' && link.to === id && allowed(link) && positions.get(link.from)?.generation === generation - 1));
      const x = parents.reduce((sum, link) => sum + positions.get(link.from)!.x, 0) / Math.max(1, parents.length);
      return { group, x };
    }).sort((a, b) => a.x - b.x || a.group[0].id - b.group[0].id);
    for (const { group } of sorted) for (const node of group) {
      node.x = left + CARD.step / 2;
      left += CARD.step;
      node.relation = relation.get(node.id) ?? node.relation;
    }
  }
  const links = [...positions.keys()].flatMap((id) => register.get(id)!.links.filter((link) => link.from === id && positions.has(link.to) && allowed(link)));
  // 同一对在册伴侣的共同孩子，从双线中间连一次。再婚前的孩子仍只连本人。
  const couples = new Map<number, number>();
  for (const { from, to, kind } of links) {
    if (kind !== 'partner') continue;
    couples.set(from, to);
    couples.set(to, from);
  }
  const strands = links.flatMap((link) => {
    const mate = couples.get(link.from);
    if (mate === undefined || link.kind !== 'parent' || !register.get(link.to)!.links.some((other) => other.kind === 'parent' && other.to === link.to && other.from === mate)) {
      return [{ ...link, joint: null as number | null }];
    }
    return mate < link.from ? [] : [{ ...link, joint: (positions.get(link.from)!.x + positions.get(mate)!.x) / 2 }];
  });
  return { positions, links, strands };
}
