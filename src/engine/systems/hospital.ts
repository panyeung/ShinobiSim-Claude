/**
 * 医院、私人医馆和战时医疗班。公立医院归主事管、某影定拨款，和忍校一套规矩；见 docs/MEDICINE.md。
 */
import { ADULT, present, rankOf, type Sim } from '../sim';
import type { Hospital, Nation, Person, SchoolFund } from '../types';
import { artsOf, fameTier, finishStudy, MED_ARTS, recordCase, reputation } from './medicine';
import { chiefOf, SCHOOL } from './school';
import { arrearsAt, move } from './treasury';

export const HOSPITAL = {
  /** 公立医院的造价，和忍校一样。 */
  food: 8,
  materials: 4,
  /** 私人医馆：要到名医，花这么多钱。 */
  privateCost: 30,
  privateSeats: 3,
  privateSalary: 1,
  /** 医馆里资历浅的每月跟同事学会一门入门医术的机会（万分比）。 */
  teachBP: 500,
  /** 旁人主事建院、补聘，名医开馆的机会（万分比）。 */
  buildBP: 100,
  hireBP: 2000,
  openBP: 50,
  /** 打仗时每多一名医师，倒下的人抬回来的机会加这么多，至多这么多。 */
  carry: 300,
  carryCap: 1500,
} as const;

export const hospitalsOf = (sim: Sim): Hospital[] => sim.w.hospitals ?? [];
export const publicAt = (sim: Sim, settlement: string): Hospital | undefined => hospitalsOf(sim).find((item) => item.settlement === settlement && item.owner === undefined);
export const ownedBy = (sim: Sim, id: number): Hospital | undefined => hospitalsOf(sim).find((item) => item.owner === id);
export const worksAt = (sim: Sim, id: number): Hospital | undefined => hospitalsOf(sim).find((item) => item.owner === id || item.staff.includes(id));

/** 某影是受控角色时照其所定；旁人看国库。 */
export function healthFundOf(sim: Sim, nation: Nation | undefined): SchoolFund {
  if (nation === undefined) return 'mid';
  const ruler = nation.ruler === null ? null : sim.person(nation.ruler);
  if (ruler === null || sim.isPlayer(ruler)) return nation.healthFund ?? 'mid';
  return nation.purse.coins >= 80 ? 'high' : nation.purse.coins < 20 ? 'low' : 'mid';
}
const terms = (sim: Sim, hospital: Hospital): { seats: number; salary: number; grant: number } => (hospital.owner === undefined
  ? SCHOOL.fund[healthFundOf(sim, sim.nationOf(hospital.settlement))]
  : { seats: HOSPITAL.privateSeats, salary: HOSPITAL.privateSalary, grant: 0 });
export const staffSeats = (sim: Sim, hospital: Hospital): number => terms(sim, hospital).seats;
export const staffSalary = (sim: Sim, hospital: Hospital): number => terms(sim, hospital).salary;

/** 能不能在这里行医，不问愿不愿意、有没有空位。 */
export function doctorProblem(sim: Sim, settlement: string, doctor: Person): string | null {
  if (rankOf(doctor, 'healer') === 0) return 'HEALER_REQUIRED';
  if (!present(doctor)) return 'CHARACTER_UNAVAILABLE';
  if (sim.age(doctor) < ADULT) return 'TOO_YOUNG';
  if (doctor.loc !== sim.settlement(settlement).province) return 'NOT_HERE';
  if (sim.w.rogues.some((item) => item.person === doctor.id)) return 'WANTED_HERE';
  return worksAt(sim, doctor.id) === undefined ? null : 'HOSPITAL_WORKING';
}

export function hireDoctorProblem(sim: Sim, hospital: Hospital | undefined, doctor: Person, by: Person | null): string | null {
  if (hospital === undefined) return 'HOSPITAL_GONE';
  const problem = doctorProblem(sim, hospital.settlement, doctor);
  if (problem !== null) return problem;
  if (hospital.staff.length >= staffSeats(sim, hospital)) return 'HOSPITAL_FULL';
  return by === null || by.id === doctor.id || sim.trusted(doctor.id, by) || sim.relation(doctor.id, by.id).trust >= 0 ? null : 'SCHOOL_UNWILLING';
}

export function hireDoctor(sim: Sim, hospital: Hospital, doctor: Person): void {
  hospital.staff.push(doctor.id);
  sim.emit('hospital_hired', [doctor.id], { settlement: hospital.settlement }, sim.isPlayer(doctor) || (hospital.owner !== undefined && sim.isPlayer(sim.person(hospital.owner))) ? 2 : 1);
}

export function releaseDoctor(sim: Sim, hospital: Hospital, id: number, reason: 'quit' | 'dismissed' | 'away' | 'unpaid' | 'closed'): void {
  hospital.staff = hospital.staff.filter((item) => item !== id);
  const player = sim.w.player.id;
  const mine = id === player || hospital.owner === player || chiefOf(sim, hospital.settlement)?.id === player;
  sim.emit('hospital_left', [id], { settlement: hospital.settlement, reason }, mine ? 2 : 1);
}

export function hospitalFoundProblem(sim: Sim, settlement: string): string | null {
  if (publicAt(sim, settlement) !== undefined) return 'HOSPITAL_EXISTS';
  if (arrearsAt(sim, settlement) > 0) return 'TREASURY_ARREARS';
  const { stock } = sim.settlement(settlement);
  return stock.food >= HOSPITAL.food && stock.materials >= HOSPITAL.materials ? null : 'INSUFFICIENT_STOCK';
}

export function foundHospital(sim: Sim, settlement: string, by: Person): void {
  const { stock } = sim.settlement(settlement);
  stock.food -= HOSPITAL.food;
  stock.materials -= HOSPITAL.materials;
  (sim.w.hospitals ??= []).push({ settlement, staff: [] });
  sim.emit('hospital_founded', [by.id], { settlement }, 2);
}

export function openProblem(sim: Sim, doctor: Person): string | null {
  const home = sim.mainSettlement(doctor.loc);
  if (rankOf(doctor, 'healer') === 0) return 'HEALER_REQUIRED';
  if (fameTier(doctor) < 2) return 'HOSPITAL_FAME';
  if (!present(doctor) || home === undefined) return 'CHARACTER_UNAVAILABLE';
  if (worksAt(sim, doctor.id) !== undefined) return 'HOSPITAL_WORKING';
  return doctor.coins >= HOSPITAL.privateCost ? null : 'INSUFFICIENT_COINS';
}

export function openPrivate(sim: Sim, doctor: Person): void {
  const home = sim.mainSettlement(doctor.loc)!;
  move(doctor, home.stock, HOSPITAL.privateCost);
  (sim.w.hospitals ??= []).push({ settlement: home.id, staff: [], owner: doctor.id });
  sim.emit('hospital_founded', [doctor.id], { settlement: home.id, private: true }, sim.isPlayer(doctor) ? 3 : 2);
}

export function closeHospital(sim: Sim, hospital: Hospital): void {
  for (const id of [...hospital.staff]) releaseDoctor(sim, hospital, id, 'closed');
  sim.w.hospitals = hospitalsOf(sim).filter((item) => item !== hospital);
}

export function dropFromHospitals(sim: Sim, dead: ReadonlySet<number>): void {
  if (sim.w.hospitals === undefined) return;
  sim.w.hospitals = sim.w.hospitals.filter((item) => item.owner === undefined || !dead.has(item.owner));
  for (const hospital of sim.w.hospitals) hospital.staff = hospital.staff.filter((id) => !dead.has(id));
}

/** 走开或被俘的离院；月俸发不出也留不住。公立从村库出，私人医馆由馆主出。 */
function payroll(sim: Sim, hospital: Hospital): void {
  const town = sim.settlement(hospital.settlement);
  for (const id of [...hospital.staff]) {
    const doctor = sim.person(id);
    if (doctor.captive !== null || doctor.loc !== town.province) releaseDoctor(sim, hospital, id, 'away');
  }
  const { seats, salary, grant } = terms(sim, hospital);
  while (hospital.staff.length > seats) releaseDoctor(sim, hospital, hospital.staff[hospital.staff.length - 1], 'dismissed');
  const purse = hospital.owner === undefined ? town.stock : sim.person(hospital.owner);
  const nation = sim.nationOf(town.id);
  for (const id of [...hospital.staff]) {
    if (grant > 0 && nation !== undefined && nation.capital !== town.id) move(nation.purse, town.stock, grant);
    if (purse.coins < salary) releaseDoctor(sim, hospital, id, 'unpaid');
    else move(purse, sim.person(id), salary);
  }
}

/** 同在一院，资历浅的跟同事学入门医术。 */
function rounds(sim: Sim, hospital: Hospital): void {
  const doctors = [...(hospital.owner === undefined ? [] : [hospital.owner]), ...hospital.staff].map((id) => sim.person(id));
  if (doctors.length < 2 || !sim.chance('medical', HOSPITAL.teachBP)) return;
  for (const pupil of doctors) {
    for (const master of doctors) {
      const next = MED_ARTS.find((item) => item.tier === 1 && artsOf(master).includes(item.id) && !artsOf(pupil).includes(item.id));
      if (next !== undefined && !sim.isPlayer(pupil)) return finishStudy(sim, pupil, next.id, master);
    }
  }
}

/** 受控角色身为受雇医师时，每月跟着学一次。 */
export function hospitalMonth(sim: Sim): void {
  for (const hospital of hospitalsOf(sim)) {
    payroll(sim, hospital);
    rounds(sim, hospital);
    const chief = hospital.owner === undefined ? chiefOf(sim, hospital.settlement) : sim.person(hospital.owner);
    if (chief !== null && sim.isPlayer(chief)) continue;
    if (hospital.staff.length >= staffSeats(sim, hospital) || (hospital.staff.length > 0 && !sim.chance('medical', HOSPITAL.hireBP))) continue;
    const found = sim.living.filter((person) => !sim.isPlayer(person) && hireDoctorProblem(sim, hospital, person, chief) === null)
      .sort((a, b) => b.skills.medicine - a.skills.medicine || a.id - b.id)[0];
    if (found !== undefined) hireDoctor(sim, hospital, found);
  }
  for (const office of sim.w.offices) {
    if (office.holder === null || office.holder === sim.w.player.id || publicAt(sim, office.settlement) !== undefined) continue;
    const town = sim.settlement(office.settlement);
    if (town.stock.food < 30 || hospitalFoundProblem(sim, town.id) !== null || !sim.chance('medical', HOSPITAL.buildBP)) continue;
    foundHospital(sim, town.id, sim.person(office.holder));
  }
  for (const person of sim.living) {
    if (!sim.isPlayer(person) && fameTier(person) >= 2 && openProblem(sim, person) === null && sim.chance('medical', HOSPITAL.openBP)) openPrivate(sim, person);
  }
}

/** 一国打仗时派得出的医疗班：本国各院在岗的医师。 */
export function medicalCorps(sim: Sim, nation: Nation): Person[] {
  const members = new Set(nation.members);
  return hospitalsOf(sim).filter((item) => members.has(item.settlement))
    .flatMap((item) => [...(item.owner === undefined ? [] : [item.owner]), ...item.staff])
    .map((id) => sim.person(id)).filter((person) => !sim.isPlayer(person) && present(person) && rankOf(person, 'healer') > 0);
}
export const corpsCarry = (count: number): number => Math.min(HOSPITAL.carryCap, HOSPITAL.carry * count);

/** 战役之后医疗班救治本方重伤员，每人一名。 */
export function corpsAid(sim: Sim, medics: readonly Person[], side: readonly number[], aid: (sim: Sim, healer: Person, patient: Person) => void): void {
  const hurt = side.map((id) => sim.person(id)).filter((person) => person.died === null && person.injuries.some((injury) => injury.level >= 2 && injury.tended === undefined));
  for (const [index, patient] of hurt.entries()) {
    const medic = medics.filter((item) => item.id !== patient.id && item.energy >= 150)[index % Math.max(1, medics.length)] ?? medics.find((item) => item.id !== patient.id && item.energy >= 150);
    if (medic === undefined) return;
    const worst = Math.max(...patient.injuries.map((injury) => injury.level));
    aid(sim, medic, patient);
    recordCase(sim, medic, 'injury:torso');
    reputation(sim, medic, patient, worst, true);
  }
}
