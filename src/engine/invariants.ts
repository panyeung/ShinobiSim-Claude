import { artOf } from './systems/medicine';
import { GEAR, owned, POUCH_LIMIT } from './systems/gear';
import { chakraMax } from './systems/chakra';
import { BASE } from './content';
import { hereOf, viewOf, type Content } from './registry';
import { PROJECT, PROJECTS, SLOTS } from './systems/projects';
import type { World } from './types';
import { scaleOf } from './sim';
import { LIFE } from './systems/lifespan';
import { lifeDef, lifeOption, MAX_MARKS } from './life';
import { errandDef } from './errand';
import { storyDef, storyStep } from './story';
import { parleyWar, PEACE } from './systems/envoys';
import { validSeekPlan } from './systems/seek-plan';
import { validBeliefPeople } from './systems/beliefs';
import { validRelayReceipts } from './systems/relay';
import { peopleIn } from './systems/contracts';
import { byText, sum } from './util';
import { TALENTS } from './systems/talent';

/** 定居点与个人之外的各种公库。新添一种库（例如族库）只在这里登记，账目与欠款检查随之生效。 */
export const funds = (world: World): { coins: number }[] => [...world.nations.map((item) => item.purse), ...world.clans.flatMap((clan) => (clan.purse === undefined ? [] : [clan.purse]))];
export const totalCoins = (world: World): number =>
  sum(world.settlements.map((item) => item.stock.coins)) + sum(world.contracts.map((item) => item.escrow)) + sum(world.people.map((item) => item.coins)) + sum(world.spoils.map((item) => item.coins))
  + sum((world.underground?.gangs ?? []).map((item) => item.coins)) + sum((world.underground?.orders ?? []).map((item) => item.price))
  + sum((world.commissions ?? []).map((item) => item.fee)) + sum(funds(world).map((item) => item.coins));
/** 去掉从世界之外进出的钱之后，应当正好是开局各镇的存钱。 */
export const netCoins = (world: World): number => totalCoins(world) - world.money.in + world.money.out;
export const totalPopulation = (world: World): number => sum(world.settlements.map((item) => item.population)) + world.casualties - (world.popChange ?? 0);

/** 逐条检查世界不变量，返回全部问题。读档与测试都使用它。 */
export function problems(world: World, whole: Content): string[] {
  const content = viewOf(whole, hereOf(world));
  const out: string[] = [];
  const check = (ok: boolean, text: string): void => {
    if (!ok && out.length < 50) out.push(text);
  };
  const provinces = new Set(content.provinces.map((item) => item.id));
  const realms = new Set(content.realms.map((item) => item.id));
  const alive = (id: number | null): boolean => id === null || world.people[id]?.died === null;
  const settlements = new Set(world.settlements.map((item) => item.id));

  check(world.contentHash === content.hash, '内容哈希不一致');
  // 世界里有的省与家族，内容里都要有，自带的一个不少；家族的镇子、镇子当家的家族也都在，否则有人无家可归。
  check(provinces.size === world.provinces.length && content.provinces.length === world.provinces.length && BASE.provinces.every((item) => provinces.has(item.id)), '省份无效');
  const clans = new Set(world.clans.map((item) => item.id));
  check(clans.size === world.clans.length && content.clans.length === world.clans.length && BASE.clans.every((item) => clans.has(item.id)), '家族无效');
  check(content.clans.every((item) => settlements.has(item.home)) && content.settlements.every((item) => settlements.has(item.id) && clans.has(item.clan)), '家族与定居点对不上');
  check(world.settlements.every((item) => provinces.has(item.province)), '定居点不在这个世界的省里');
  check(totalCoins(world) === sum(content.settlements.map((item) => item.coins)) + world.money.in - world.money.out, `货币账目对不上：${totalCoins(world)}`);
  check(funds(world).every((item) => item.coins >= 0), '公库欠款');
  check(totalPopulation(world) === 1000 * content.settlements.length, `人口不守恒：${totalPopulation(world)}`);
  check(world.people.filter((person) => person.died === null).length <= scaleOf(world).cap, '在世人数超限');
  check(alive(world.player.id), '受控角色已故');
  check(new Set(world.player.former).size === world.player.former.length && world.player.former.every((id) => world.people[id] !== undefined), '退隐过的人记错了');
  const { heir, will, charge, id } = world.player;
  check(heir === null || (heir !== id && world.people[heir]?.died === null), '指定的继承人无效');
  check(world.player.match === null || world.player.match.person === null || world.people[world.player.match.person] !== undefined, '说媒请来的人不存在');
  check(id !== null || (heir === null && will === null && charge === null), '旁观时留着后事');
  for (const wish of [will, charge?.wish]) {
    if (wish === undefined || wish === null) continue;
    check(wish.kind === 'technique' ? content.techniques.some((item) => item.id === wish.technique) : wish.kind === 'ruin' ? world.ruins.some((item) => item.id === wish.ruin) : world.people[wish.person] !== undefined, '遗愿指向不存在的东西');
  }
  const things = new Set([content.techniques, content.creatures, content.ruins, content.realms, content.artifacts, content.pacts, content.paths].flatMap((list) => list.map((item) => item.id)));
  const known = (about: string | null): boolean => about === null || things.has(about);
  world.people.forEach((person, index) => {
    const at = `角色 ${index}`;
    check(person.id === index, `${at} 编号错位`);
    check(person.parents.every((id) => id < index) || person.parents.every((id) => world.people[id] !== undefined), `${at} 双亲不存在`);
    check(person.parents.every((id) => world.people[id].born < person.born), `${at} 比双亲年长`);
    check(provinces.has(person.loc) || realms.has(person.loc), `${at} 位置无效`);
    check(person.coins >= 0, `${at} 欠款`);
    if (person.doctor !== undefined) {
      const { arts, fame } = person.doctor;
      check(fame >= 0 && fame <= 1000 && new Set(arts).size === arts.length && arts.every((id) => artOf(id) !== undefined), `${at} 行医记录无效`);
    }
    check(person.gear.pouch.length <= POUCH_LIMIT && person.gear.pouch.every((id) => GEAR[id].kind === 'tool') && person.gear.worn.every((id) => GEAR[id].kind !== 'tool')
      && new Set(person.gear.worn.map((id) => GEAR[id].slot)).size === person.gear.worn.length && Object.values(person.gear.spare).every((value) => value > 0), `${at} 装备栏位有误`);
    check(person.died === null || owned(person).length === 0, `${at} 死后仍带着装备`);
    check(validSeekPlan(world, person), `${at} 寻医计划无效`);
    check(validRelayReceipts(person, world.people.length, world.provinces), `${at} 转述回执无效`);
    check(person.beliefs.every((belief) => validBeliefPeople(belief, world.people.length)), `${at} 消息人物无效`);
    check(person.beliefs.every((belief) => belief.topic !== 'location' || provinces.has(belief.value)), `${at} 消息地点无效`);
    check(person.beliefs.length <= 16 && person.memories.length <= 32 && person.careers.length <= 3 && person.traits.length <= 4, `${at} 记录超限`);
    check(Math.abs(person.renown) <= 1000, `${at} 名声越界`);
    check(person.life.length <= MAX_MARKS && person.life.every((mark) => {
      const option = lifeOption(content, mark.event, mark.option);
      return option !== undefined && known(mark.about) && (mark.echo === null || (person.died === null && option.echo !== undefined)) && (mark.from === null || option.echo?.legacy !== undefined);
    }), `${at} 往事无效`);
    if (person.died !== null) {
      check(person.vitality === 0 && person.activity === null && person.captive === null && person.coins === 0, `${at} 死后仍有动态状态`);
      return;
    }
    check(person.vitality >= 1 && person.vitality <= 1000, `${at} 生命越界 ${person.vitality}`);
    check(person.energy >= 0 && person.energy <= 1000, `${at} 能量越界 ${person.energy}`);
    check((person.stolen ?? []).every((item) => clans.has(item.clan)), `${at} 偷学记录指向不存在的家族`);
    check(person.eye === undefined || (person.eye.stage >= 0 && person.eye.stage <= 3 && person.eye.wear >= 0 && person.eye.wear <= 100), `${at} 瞳术无效`);
    check((person.graft?.eye !== true || person.eye !== undefined), `${at} 移植记录没有对应的眼`);
    check(person.graft === undefined || person.graft.noBlood === true || person.blood !== null, `${at} 移植记录没有对应的血继`);
    check(person.fused === null || person.blood !== null, `${at} 没有血继却觉醒了`);
    check(person.natures.length >= 1 && person.natures.length <= 2 && new Set(person.natures).size === person.natures.length, `${at} 查克拉属性无效`);
    check(person.span.born > 0 && (person.span.care ?? 0) <= LIFE.careMost && (person.span.stolen ?? 0) <= LIFE.stolenMost && (person.waning ?? 0) <= 100, `${at} 寿元越界`);
    check(person.chakra >= 0 && person.chakra <= chakraMax(person), `${at} 查克拉越界 ${person.chakra}`);
    check([person.volume, person.control].every((value) => value >= 0 && value <= 10000), `${at} 查克拉量或控制越界`);
    check(Object.values(person.talent).every((value) => Number.isInteger(value) && value >= 0 && value < TALENTS.length), `${at} 天赋越界`);
    check(person.ninja >= 0 && person.ninja <= 3 && person.deeds >= 0, `${at} 忍者等级或实绩越界`);
    check(person.stress >= 0 && person.stress <= 1000, `${at} 压力越界`);
    check(Object.values(person.temper).every((value) => value >= 0 && value <= 10000), `${at} 性格越界`);
    check(person.captive === null || (alive(person.captive.by) && person.captive.by !== index), `${at} 看守无效`);
    check(person.captive === null || person.activity === null, `${at} 被俘仍在活动`);
    const activity = person.activity;
    if (activity?.kind === 'teach') {
      const other = world.people[activity.student].activity;
      check(other?.kind === 'learn' && other.teacher === index, `${at} 学生没有在听课`);
    }
    if (activity?.kind === 'rehearse') {
      for (const id of activity.mates) {
        const other = world.people[id]?.activity;
        check(other?.kind === 'rehearse' && other.combo === activity.combo && other.mates.includes(index), `${at} 合练的同伴没有在合练`);
      }
    }
    if (activity?.kind === 'learn') {
      const other = world.people[activity.teacher].activity;
      check(other?.kind === 'teach' && other.student === index, `${at} 教师没有在授课`);
    }
    if (realms.has(person.loc)) check(world.realms.find((realm) => realm.id === person.loc)?.visitor === index, `${at} 滞留灵界`);
  });
  for (const settlement of world.settlements) check(Object.values(settlement.stock).every((value) => value >= 0 && value <= 100_000) && settlement.population > 0, `${settlement.id} 存量越界`);
  for (const office of world.offices) check(settlements.has(office.settlement) && alive(office.holder), `办公室 ${office.settlement} 无效`);
  check(new Set(world.offices.map((item) => item.holder).filter((id) => id !== null)).size === world.offices.filter((item) => item.holder !== null).length, '一人兼任多个办公室');
  for (const clan of world.clans) check(alive(clan.leader), `家族 ${clan.id} 首领已故`);
  const branches = new Map(world.branches.map((item) => [item.id, item]));
  check(branches.size === world.branches.length, '支系重复');
  for (const branch of world.branches) {
    const head = world.people[branch.head];
    check(clans.has(branch.clan) && settlements.has(branch.seat) && world.people[branch.founder] !== undefined && head !== undefined, `支系 ${branch.id} 无效`);
    check(world.branches.filter((item) => item.clan === branch.clan).length <= 2, `家族 ${branch.clan} 支系超限`);
  }
  check((world.player.dossiers ?? []).every((item) => world.people[item.person] !== undefined), '底细记录指向不存在的人');
  const challenge = world.challenge;
  if (challenge !== undefined) check([challenge.from, challenge.to, challenge.player, ...challenge.ours, ...challenge.theirs].every((id) => world.people[id] !== undefined), '决斗之约无效');
  const examined = new Set(world.exam?.session?.teams.flatMap((team) => team.members) ?? []);
  check(world.people.every((person, id) => person.activity?.kind !== 'exam' || examined.has(id)), '考场之外有人还在考试');
  const doctors = (world.hospitals ?? []).flatMap((item) => [...(item.owner === undefined ? [] : [item.owner]), ...item.staff]);
  check(new Set(doctors).size === doctors.length && doctors.every((id) => world.people[id] !== undefined && world.people[id].died === null)
    && (world.hospitals ?? []).every((item) => item.staff.length <= 3 && world.settlements.some((town) => town.id === item.settlement)), '医院记录无效');
  const taught = (world.schools ?? []).flatMap((school) => school.teachers);
  check(new Set(taught).size === taught.length && taught.every(alive), '忍校老师无效');
  check(new Set((world.schools ?? []).map((school) => school.settlement)).size === (world.schools ?? []).length
    && (world.schools ?? []).every((school) => school.teachers.length <= 3 && world.settlements.some((item) => item.id === school.settlement)), '忍校记录无效');
  const running = world.projects?.running ?? [];
  const pending = world.projects?.pending ?? [];
  const sealed = world.projects?.sealed ?? [];
  const shops = world.projects?.shops ?? [];
  const everyRun = [...running, ...pending, ...sealed];
  check(running.every((run) => world.people[run.person] !== undefined && run.done < PROJECTS[run.id].months), '长期项目记录无效');
  check(running.every((run) => running.filter((other) => other.person === run.person && PROJECTS[other.id].occupies === PROJECTS[run.id].occupies).length <= (PROJECTS[run.id].occupies ? SLOTS.character : SLOTS.background)), '长期项目超过了能同时做的数目');
  check(running.every((run) => run.id !== 'shop' || running.filter((other) => other.id === 'shop' && other.person === run.person).length <= 1), '同一个人同时经营多家铺子');
  check(new Set(everyRun.map((run) => run.runId)).size === everyRun.length && everyRun.every((run) => run.runId.length > 0), '项目实例编号重复或为空');
  check(everyRun.every((run) => run.done >= 0 && run.done < PROJECTS[run.id].months && run.quality >= PROJECT.qualityLeast && run.quality <= PROJECT.qualityMost), '项目实例进度或品质越界');
  check(everyRun.every((run) => run.town === null || settlements.has(run.town)), '项目店址无效');
  check(running.every((run) => run.id !== 'shop' || run.revision === 0 || run.town !== null), '接手后的铺子缺少店址');
  check(running.every((run) => world.people[run.owner] !== undefined && (run.previous === undefined || world.people[run.previous] !== undefined)
    && (run.revision === 0 ? run.owner === run.person && run.previous === undefined : run.previous !== undefined && run.previous !== run.person)), '运行中的项目实例记录无效');
  check(pending.every((run) => run.id === 'shop' && run.revision >= 1 && run.previous !== undefined && world.people[run.owner] !== undefined && world.people[run.previous] !== undefined
    && run.person === world.player.id && world.people[run.person]?.died === null && run.person !== run.previous), '待接手的项目记录无效');
  check(sealed.every((run) => run.id === 'shop' && run.revision >= 1 && run.previous !== undefined && world.people[run.owner] !== undefined && world.people[run.previous] !== undefined), '封存的项目记录无效');
  check(new Set(shops.map((shop) => shop.owner)).size === shops.length, '同一个人有多家已开成的铺子');
  check(!running.some((run) => run.id === 'shop' && shops.some((shop) => shop.owner === run.person)), '在建铺子与已开成的铺子同时存在');
  const pupils = (world.bonds ?? []).map((bond) => bond.pupil);
  check(new Set(pupils).size === pupils.length && (world.bonds ?? []).every((bond) => bond.pupil !== bond.mentor && alive(bond.pupil) && alive(bond.mentor)), '师徒记录无效');
  const heirs = (world.bonds ?? []).filter((bond) => bond.heir === true).map((bond) => bond.mentor);
  check(new Set(heirs).size === heirs.length, '嫡传弟子重复');
  check(world.clans.every((clan) => new Set(clan.elders ?? []).size === (clan.elders ?? []).length && (clan.elders ?? []).every(alive)), '长老席无效');
  check(world.clans.every((clan) => (clan.industries ?? []).every((item) => item.staff.length <= item.level && item.staff.every((id) => world.people[id] !== undefined))), '族中产业记录无效');
  check([...(world.clanAllies ?? []), ...(world.clanWars ?? [])].every((item) => item.a !== item.b && clans.has(item.a) && clans.has(item.b)), '盟约或族战记录无效');
  const guested = (world.guests ?? []).map((item) => item.person);
  check(new Set(guested).size === guested.length && guested.every(alive), '客卿记录无效');
  const squadded = (world.squads ?? []).flatMap((squad) => [squad.leader, ...squad.members.map((member) => member.id)]);
  check(new Set(squadded).size === squadded.length && squadded.every(alive), '小队成员无效');
  check((world.squads ?? []).every((squad) => squad.members.length >= 1 && squad.members.length <= 3), '小队人数越界');
  const call = world.duty?.call;
  if (call !== undefined && call !== null) check(world.people[call.person] !== undefined, '军令无效');
  const join = world.duty?.join;
  if (join !== undefined && join !== null) check(world.people[join.person] !== undefined, '应征无效');
  const { motion } = world.council;
  if (motion !== null) check(clans.has(motion.clan) && world.people[motion.person] !== undefined && world.people[motion.player] !== undefined && (motion.branch === null) === (motion.kind === 'split'), '族议无效');
  for (const person of world.people) if (person.branch !== null) check(branches.get(person.branch)?.clan === person.clan, `人物 ${person.id} 的支系无效`);
  check(world.clans.every((clan) => clan.leader === null || world.people[clan.leader]?.branch === null), '族长不该在支系里');
  for (const contract of world.contracts) check(alive(contract.taker) && peopleIn(contract.goal).every(alive) && !peopleIn(contract.goal).includes(contract.taker ?? -1) && settlements.has(contract.issuer) && contract.escrow >= contract.reward, `合约 ${contract.id} 无效`);
  for (const { id, goal } of world.contracts) if (goal.kind === 'errand') check(errandDef(content, goal.errand) !== undefined && content.provinces.some((item) => item.id === goal.province), `差事 ${id} 无效`);
  check(world.contracts.length <= 48, '合约超限');
  const members = world.nations.flatMap((nation) => nation.members);
  check(new Set(members).size === members.length && members.every((id) => settlements.has(id)), '国家成员重复或不存在');
  check(members.length === world.settlements.length, '有定居点不属于任何国家');
  for (const nation of world.nations) check(nation.members.includes(nation.capital) && nation.legitimacy >= 0 && nation.legitimacy <= 10000 && alive(nation.ruler), `国家 ${nation.name} 无效`);
  for (const person of world.people) check(person.died !== null || person.nation === null || world.nations.some((item) => item.id === person.nation), `人物 ${person.name} 归属的国家不存在`);
  const beasts = world.beasts ?? [];
  const hosts = beasts.flatMap((item) => (item.host === null ? [] : [item.host]));
  check(new Set(beasts.map((item) => item.id)).size === beasts.length && new Set(hosts).size === hosts.length, '尾兽或人柱力重复');
  check(hosts.every((id) => world.people[id]?.died === null), '人柱力不在世');
  check(beasts.every((item) => item.tame >= 0 && item.tame <= 1000 && (item.host === null || item.province === null)
    && (item.province === null || world.provinces.includes(item.province))), '尾兽状态不对');
  const sale = world.underground?.sale;
  check(sale === undefined || beasts.some((item) => item.id === sale.beast && item.host === null && item.province === null), '待售的尾兽不对');
  check(world.sealing?.offer === undefined || beasts.some((item) => item.id === world.sealing!.offer!.beast && item.host === null && item.province === null), '等待封印的尾兽不对');
  check(world.people.every((person) => Object.values(person.kin?.arts ?? {}).every((value) => value >= 0 && value <= 100) && (person.kin?.armed ?? []).every((id) => person.kin!.arts[id] !== undefined)), '禁术记录不对');
  check(world.people.every((person) => [person.kin?.puppet, person.kin?.shade].every((item) => item === undefined || (world.people[item.body] !== undefined && world.people[item.body].died !== null))), '亡者术记录不对');
  check((world.kinCases ?? []).every((item) => world.people[item.person] !== undefined && item.month <= world.month && item.victims.every((id) => world.people[id] !== undefined)), '禁术旧案不对');
  const roots = world.roots ?? [];
  const rooted = roots.flatMap((item) => item.members);
  check(new Set(rooted).size === rooted.length && new Set(roots.map((item) => item.nation)).size === roots.length
    && roots.every((item) => item.members.includes(item.leader) && item.members.length <= 8 && item.exposure >= 0 && item.exposure < 100 && item.members.every((id) => world.people[id] !== undefined)), '根的名册不对');
  const spying = world.spying;
  if (spying !== undefined) {
    check(spying.plants.every((item) => alive(item.person) && settlements.has(item.at)) && new Set(spying.plants.map((item) => item.person)).size === spying.plants.length, '间谍记录不对');
    check(spying.cases.every((item) => world.people[item.person] !== undefined) && new Set(spying.cases.map((item) => item.person)).size === spying.cases.length, '在押案子不对');
    check(spying.found.every((id) => spying.plants.some((item) => item.person === id)), '查出的间谍不对');
    check(spying.op === undefined || (alive(spying.op.person) && settlements.has(spying.op.settlement)), '潜入记录不对');
  }
  const anbu = world.anbu?.members ?? [];
  check(new Set(anbu.map((item) => item.person)).size === anbu.length && anbu.every((item) => world.people[item.person] !== undefined && item.exposure >= 0 && item.exposure < 100), '暗部名册不对');
  check(anbu.every((item) => anbu.filter((other) => other.nation === item.nation).length <= 6), '暗部超员');
  check(new Set((world.rogues ?? []).map((item) => item.person)).size === (world.rogues ?? []).length && (world.rogues ?? []).every((item) => world.people[item.person] !== undefined), '叛忍榜重复或无此人');
  const posted = world.rankings;
  const boards = posted === undefined ? [] : [posted.all, ...Object.values(posted.nations)].flatMap((lists) => Object.values(lists));
  check((posted === undefined || posted.month <= world.month) && boards.every((ids) => ids.length <= 10 && new Set(ids).size === ids.length && ids.every((id) => world.people[id] !== undefined)), '排行榜记录不对');
  check([posted?.houses ?? [], posted?.villages ?? []].every((ids) => ids.length <= 10 && new Set(ids).size === ids.length), '家族榜或忍村榜记录不对');
  const gangs = world.underground?.gangs ?? [];
  const outlaws = gangs.flatMap((item) => item.members);
  check(gangs.length <= 8 && new Set(gangs.map((item) => item.id)).size === gangs.length && new Set(outlaws).size === outlaws.length, '地下组织重复或超限');
  check(gangs.every((item) => item.members.length <= 8 && item.members.includes(item.leader) && item.members.every((id) => world.people[id] !== undefined) && item.coins >= 0), '地下组织成员不对');
  check((world.underground?.markets ?? []).every((item) => settlements.has(item.settlement) && (item.gang === null || gangs.some((gang) => gang.id === item.gang))), '黑市记录无效');
  check((world.underground?.orders ?? []).every((item) => gangs.some((gang) => gang.id === item.gang) && world.people[item.client] !== undefined && world.people[item.target] !== undefined), '黑市单子无效');
  for (const war of world.wars) check(world.nations.some((item) => item.id === war.aggressor) && world.nations.some((item) => item.id === war.defender) && (war.morale ?? []).every((value) => value > 0), `战争 ${war.id} 无效`);
  for (const { name, customs } of world.nations) check(Object.values(customs.changed).every((month) => month <= world.month) && customs.peace <= world.month, `国家 ${name} 的规矩记录无效`);
  for (const nation of world.nations) check(nation.overlord === undefined || (nation.overlord !== nation.id && world.nations.some((item) => item.id === nation.overlord && item.overlord === undefined)), `国家 ${nation.name} 的宗主无效`);
  const treaties = world.truces.filter((item) => item.treaty === true);
  check(treaties.every((item) => byText(item.a, item.b) < 0 && [item.a, item.b].every((id) => world.nations.some((nation) => nation.id === id))
    && world.truces.filter((other) => (other.a === item.a && other.b === item.b) || (other.a === item.b && other.b === item.a)).length === 1
    && !world.wars.some((war) => [war.aggressor, war.defender].every((id) => id === item.a || id === item.b) && item.until > world.month)), '和约无效');
  const distrusted = (world.distrust ?? []).map((item) => item.nation);
  check(new Set(distrusted).size === distrusted.length && distrusted.every((id) => world.nations.some((nation) => nation.id === id)), '失信记录无效');
  // 仗在当月打完时，和议与差事下个月才撤，所以只查人在不在、条件合不合规矩。
  const { offer, mission } = world.parley ?? {};
  check([offer, mission].every((item) => item === undefined || (parleyWar(world, item) !== undefined
    && item.terms.coins >= 0 && item.terms.coins <= PEACE.coins && item.terms.years >= 1 && item.terms.years <= PEACE.years))
    && (mission === undefined || world.people[mission.person] !== undefined), '和谈事项无效');
  const allied = world.alliances.flatMap((item) => [item.a, item.b]);
  check(new Set(allied).size === allied.length && allied.every((id) => world.nations.some((item) => item.id === id)), '盟约无效');
  for (const institution of world.institutions) check(settlements.has(institution.settlement) && institution.roles.every(alive) && world.blueprints.includes(institution.blueprint), `制度 ${institution.id} 无效`);
  const studied = new Set(world.knowledge.map((item) => item.id));
  check(new Set(world.blueprints).size === world.blueprints.length && studied.size === world.knowledge.length, '制度或学问重复');
  // 世界里有的制度与学问，内容里都要有，所需的也都在这个世界里，否则永远办不成。
  for (const id of world.blueprints) { const def = content.blueprints.find((item) => item.id === id); check(def !== undefined && (def.needs === null || studied.has(def.needs)), `制度 ${id} 不该在这个世界`); }
  for (const id of studied) { const def = content.knowledge.find((item) => item.id === id); check(def !== undefined && def.needs.every((need) => studied.has(need)), `学问 ${id} 不该在这个世界`); }
  for (const project of world.research) check(world.institutions.some((item) => item.id === project.institution), `研究 ${project.id} 没有学院`);
  for (const item of world.knowledge) check(item.carriers.every(alive) && item.carriers.length <= 8 && (item.status === 'known' || item.archive === null), `知识 ${item.id} 无效`);
  check(world.spoils.every((item) => world.people[item.taker]?.died === null && world.people[item.from] !== undefined), '待分的缴获无主');
  check(world.artifacts.every((item) => item.holder.kind !== 'spoils' || world.spoils.some((spoil) => spoil.artifacts.includes(item.id))), '文物搁置无主');
  check(world.grudges.every((item) => world.people[item.from]?.died === null && world.people[item.to]?.died === null && item.value > 0), '记账的人无效');
  check((world.commissions ?? []).every((item) => world.people[item.crafter] !== undefined && world.people[item.client] !== undefined && settlements.has(item.town))
    && new Set((world.commissions ?? []).map((item) => item.crafter)).size === (world.commissions ?? []).length, '定做单无效');
  check(world.bid === undefined || world.people[world.bid.client] !== undefined, '定做的来客不存在');
  const counts = [...world.settlements.flatMap((item) => [item.goods, item.mines]), ...world.people.map((item) => item.goods), ...world.spoils.map((item) => item.goods)];
  check(counts.every((goods) => Object.values(goods ?? {}).every((value) => value > 0)), '稀有材料数目无效');
  check(world.people.every((item) => item.died === null || item.goods === undefined), '死后仍带着稀有材料');
  const workshops = world.workshops ?? [];
  const breathing = (id: number): boolean => world.people[id]?.died === null;
  const students = workshops.flatMap((item) => item.apprentices);
  check(workshops.every((item) => breathing(item.owner) && item.apprentices.every(breathing)) && new Set(workshops.map((item) => item.owner)).size === workshops.length && new Set(students).size === students.length, '工坊记录无效');
  const blades = world.blades;
  if (blades !== undefined) {
    const holders = blades.swords.flatMap((item) => (item.holder === null ? [] : [item.holder]));
    check(blades.swords.length === 7 && new Set(holders).size === holders.length, '名刀记录无效');
    check(blades.swords.every((item) => (item.holder === null ? !item.member && (item.lost === undefined || world.provinces.includes(item.lost)) : item.lost === undefined && world.people[item.holder] !== undefined)), '名刀的下落对不上');
  }
  check((world.wards ?? []).every((item) => world.settlements.some((town) => town.id === item.settlement)), '结界所在的镇子不存在');
  check((world.secrets ?? []).every((item) => item.holders.length > 0 && item.holders.every(breathing)), '秘传记录无效');
  check(world.artifacts.every((item) => item.forged === undefined || (world.people[item.forged.maker] !== undefined && GEAR[item.forged.item].kind !== 'tool')), '名器记录无效');
  check(new Set(world.artifacts.map((item) => item.id)).size === world.artifacts.length, '文物重复');
  for (const artifact of world.artifacts) {
    const { holder } = artifact;
    check(artifact.status === 'intact' ? holder.kind !== 'none' : holder.kind === 'none', `文物 ${artifact.id} 归属矛盾`);
    if (holder.kind === 'person') {
      check(alive(holder.id), `文物 ${artifact.id} 持有人已故`);
      check(world.artifacts.filter((item) => item.holder.kind === 'person' && item.holder.id === holder.id).length <= 3, `文物持有超限`);
    }
    if (holder.kind === 'ruin') check(world.ruins.some((ruin) => ruin.id === holder.id && ruin.held === artifact.id), `文物 ${artifact.id} 不在遗迹`);
  }
  for (const ruin of world.ruins) check(content.ruins.some((item) => item.id === ruin.id && world.realms.some((realm) => realm.id === item.realm)), `遗迹 ${ruin.id} 没有定义或没有灵界`);
  for (const creature of world.creatures) check(content.creatures.some((item) => item.id === creature.id), `异兽 ${creature.id} 没有定义`);
  for (const ruin of world.ruins) check(ruin.explorations <= 6 && ruin.broken === (ruin.status !== 'sealed'), `遗迹 ${ruin.id} 状态矛盾`);
  for (const pact of world.pacts) check(alive(pact.partner) && pact.breaches < 3 && settlements.has(pact.settlement), `契约 ${pact.id} 无效`);
  check(world.pacts.length <= 8 && new Set(world.pacts.map((item) => item.partner)).size === world.pacts.length, '契约超限');
  const vows = new Set(world.vows);
  check(vows.size === world.vows.length && vows.size === content.pacts.length && new Set(world.paths).size === world.paths.length && world.paths.length === content.paths.length, '契约或觉醒之路重复，或没有定义');
  for (const pact of world.pacts) { const def = content.pacts.find((item) => item.id === pact.kind); check(def !== undefined && (def.with === undefined || def.with === pact.patron), `契约 ${pact.id} 不该在这个世界`); }
  for (const path of content.paths) check((path.asks ?? []).every((ask) => !('pact' in ask) || vows.has(ask.pact)), `觉醒之路 ${path.id} 需要的契约不在这个世界`);
  check(world.awakenings.every((item) => world.paths.includes(item.path)) && content.paths.every((path) => {
    const living = world.awakenings.filter((item) => item.path === path.id && world.people[item.person]?.died === null);
    return living.filter((item) => item.own).length <= 1 && living.filter((item) => !item.own).length <= 2;
  }), '觉醒超限');
  for (const item of world.awakenings) check(!item.active || alive(item.person), '已故者仍在觉醒');
  check(world.realms.filter((realm) => realm.visitor !== null).length <= 1, '灵界访客超限');
  const paired = world.couples.flatMap((couple) => [couple.a, couple.b]);
  check(new Set(paired).size === paired.length, '一人有多个伴侣');
  for (const choice of world.pending) check(choice.person === world.player.id, '待决选择不属于受控角色');
  for (const road of world.crossroads) check(alive(road.person) && lifeDef(content, road.event) !== undefined && (road.other === null || world.people[road.other] !== undefined) && known(road.about), `人生选择 ${road.id} 无效`);
  const { story } = world;
  if (story !== null) {
    const def = storyDef(content, story.story);
    const step = storyStep(content, story);
    check(def !== undefined && step !== undefined && step.kind !== 'end', `故事 ${story.story} 停在不存在的一步`);
    check(story.person === world.player.id && world.told.some((item) => item.story === story.story && item.person === story.person && item.end === null), '故事不属于受控角色');
    const cast = Object.values(story.roles);
    check(def === undefined || (Object.keys(def.roles).length === cast.length && Object.keys(def.roles).every((name) => name in story.roles)), '故事人物不全');
    check(new Set([story.person, ...cast]).size === cast.length + 1 && cast.every((id) => world.people[id] !== undefined) && story.lost.every((name) => name in story.roles), '故事人物无效');
    check((story.place === null || provinces.has(story.place)) && story.since >= story.begun, '故事的地点或时间无效');
  }
  check(new Set(world.told.map((item) => `${item.story}>${item.person}`)).size === world.told.length && world.told.every((item) => {
    const def = storyDef(content, item.story);
    return def !== undefined && world.people[item.person] !== undefined && (item.end === null || def.steps[item.end]?.kind === 'end');
  }), '经历过的故事无效');
  return out;
}
