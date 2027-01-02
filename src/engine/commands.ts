import { brew, brewProblem, sellPotion, sellPotionProblem, use as usePotion, useProblem } from './systems/apothecary';
import { ask, askProblem, scrollStealProblem, stealScroll } from './systems/secrets';
import type { PotionId, PeaceTerms } from './types';
import { allyClan, clanWarOf, clanWarProblem, declareClanWar, endClanPact, formPact, clanAllyProblem, peaceProblem, suePeace } from './systems/clanwar';
import { foundHouse, houseProblem } from './systems/house';
import { closeHospital, foundHospital, hireDoctor, hireDoctorProblem, hospitalFoundProblem, hospitalsOf, openPrivate, openProblem as clinicOpenProblem, releaseDoctor, worksAt } from './systems/hospital';
import { relayHealerLocation, relayProblem } from './systems/relay';
import type { RelayEvidence } from './types';
import { addMedic, medicProblem } from './systems/squad';
import type { Hospital, SchoolFund } from './types';
import { gearPrice, resalePrice } from './systems/gear';
import { assign, build, buildProblem, dealProblem, donate, donateProblem, ESTATE, sabotage, sendGift, staffProblem } from './systems/estate';
import { KIN_BOONS, type KinBoon, type RootAim, type AnbuKind, type ClanBudget, type IndustryKind, type KinId, type ProjectId } from './types';
import { signOn, signProblem, SAGE, sageProblem, seek, seekProblem, tend, tendProblem } from './systems/summons';
import { applyBlade, applyBladeProblem, rebuild, rebuildProblem, returnBlade, returnBladeProblem, seekBlade, seekBladeProblem } from './systems/blades';
import { SPY_AIMS_IDS, SPY_APPROACHES, type SpyAim, type SpyApproach } from './types';
import * as spy from './systems/espionage';
import { apprentice as wayEnter, apprenticeProblem as wayEnterProblem, practiceWay, practiceWayProblem, puppetBuild, puppetBuildProblem, puppetRepair, puppetRepairProblem, sealKin, sealKinProblem, track, trackProblem, ward, wardProblem } from './systems/ways';
import { banProblem, learnFrom, masterProblem, practice, practiceProblem, read, readProblem, request, requestProblem, setArmed, setBan, steal, stealProblem, raise, raiseProblem, summon as summonDead, summonProblem, drain, drainProblem, ritual, ritualProblem, study as studyKin, studyProblem as studyKinProblem, knowsKin, wither, witherProblem, transfer as transferLife, transferProblem, substitute, substituteProblem } from './systems/kinjutsu';
import { festivalProblem, joinFestival, type FestivalChoice } from './systems/festival';
import { graft, graftProblem } from './systems/transplant';
import { answerClanAsk, borrow, clanAsk, headOf, loanProblem, loansOf, repay, repayProblem } from './systems/loans';
import { artProblem, candidates, challengeElder, challengeProblem as clanChallengeProblem, clanState, contender, forceLeader, forceProblem, guestOf, guestProblem, houseOf, joinAsGuest, leaveGuest, clanRank, teachArt } from './systems/clan';
import { bid, bidProblem } from './systems/office';
import { accompany, accompanyProblem, answerBreakthrough, bondOf, dropBond, focusProblem, heirProblem, setFocus, takeHeir } from './systems/mentor';
import { close as closeSchool, chiefOf, found as foundSchool, foundProblem as schoolFoundProblem, hire, hireProblem, release, schoolAt, schoolTaughtBy } from './systems/school';
import { settleChakra } from './systems/chakra';
import { bidOpen, bidPay, craftersFor, forge, forgeProblem, order, orderCost, selfFee, voidOrders } from './systems/crafting';
import { clanMineProblem, openClanMine, buyGood, buyGoodProblem, embargoProblem, gatherProblem, mineProblem, openMine, sellGood, sellGoodProblem, setEmbargo, SUPPLY } from './systems/supply';
import { apprenticeProblem, closeShop, devise, deviseProblem, leave as leaveShop, masterOf, openProblem, openShop, passProblem, passSecret, takeApprentice, workshopOf, wouldJoin } from './systems/workshop';
import { nourish, nourishProblem, type Tonic } from './systems/lifespan';
import { BUY_AGE, claim, GEAR, owned, passMake, POUCH_LIMIT, receive, remove } from './systems/gear';
import { ARMS, GEAR_IDS, type GoodId, type Make, type Arm, type GearId, type LootChoice, SKILLS, type AssistPolicy, type CareerId, type ContractGoal, type GameEvent, type Order, type Permission, type Person, type Resource, type Skill, type Wish, type World, type DutyChoice, type Formation, type Strategy, STRATEGIES, type CustomKind, type Customs, CLINIC_PRICES, type ClinicPrice, SCHOOL_FUNDS, SCHOOL_SKILLS, type SchoolPolicy, type SchoolSkill, type BreakthroughChoice, TAX_RATES, type TaxRate, PLEDGES, type Account, type Lender, type Pledge } from './types';
import type { Content } from './registry';
import { ADULT, findPath, idle, inRealm, MARRIAGE_AGE, present, rankOf, scaleOf, Sim, traveling } from './sim';
import { interruptible, lessonFee, startTeaching, startTraining, startTravel, teachingMonths, teachProblem, INTENSE_ENERGY, TRAIN_ENERGY } from './systems/activity';
import { acceptProblem, cancelContract, contractOf, createContract, failContract, MAX_CONTRACTS } from './systems/contracts';
import { accept, nextStep, postingKey, postings, settle as settleContract, startWork } from './systems/jobs';
import { answerOffer, drillable, joinProblem, joinSquad, leaveSquad, squadJoined, squadLedBy, willing } from './systems/squad';
import { answerExam, liveAsk } from './systems/exam';
import { comboDef, combosOf, drillProblem, startDrill } from './systems/combo';
import type { DuelScript } from './systems/duel';
import { BOUT } from './systems/bout';
import { scout, scoutProblem } from './systems/dossier';
import { abandonActivity, fighterProblem, resolveCombat, type CombatMode, type Objective } from './systems/combat';
import { barter, barterProblem, buyFreedom, buyFreedomProblem, escort, persuade, persuadeProblem, ransom, ransomProblem, yieldProblem, yieldTo } from './systems/captivity';
import { answerOffer as answerSeal, bornHost, extract, extractProblem, hunt, huntProblem, sealerFor, TAILED, tame, tameProblem, volunteer, volunteerProblem } from './systems/tailed';
import { medArtProblem, MEDICAL } from './systems/medicine';
import { careProblem, POISON, releaseCaptive, treat, treatmentProblem, tryEscape, type TreatTarget } from './systems/health';
import { createPerson, endCouple, formCouple, giveBirth, raiseChild, partnerOf, partnershipProblem, spendTime } from './systems/family';
import { COURT, giveGift, keptInTouch, matchmake, matchProblem, trainTogether, warm } from './systems/courtship';
import { delegate } from './systems/politics';
import { careerXp, qualify, qualifyProblem } from './systems/careers';
import { answerInvite, appoint, apply as applyAnbu, applyProblem, dismiss, execute as executeMission, executeProblem, offerOf, ownMemberProblem, quit, quitProblem, recruit, recruitProblem, refuse, refuseProblem, send, sendProblem, setDirect, ruledBy } from './systems/anbu';
import { attack, attackProblem, doJob, expel, expelProblem, foundOwn, foundProblem as foundGangProblem, hire as gangHire, hireProblem as gangHireProblem, join as joinGang, joinProblem as joinGangProblem, jobProblem, leave as leaveGang, leaveProblem as leaveGangProblem, manage, manageProblem, orderSuppress, recruit as gangRecruit, recruitProblem as gangRecruitProblem, refuseJob, refuseProblem as refuseJobProblem, report, reportProblem, sendCrew, sendProblem as gangSendProblem, suppressProblem, tolerate, tolerateProblem } from './systems/underground';
import { buyBeast, buyBeastProblem, gangHunt, gangHuntProblem } from './systems/beast-hunt';
import type { GangAim, GangJob } from './types';
import { buyScroll, scrollBuyProblem, fence, fenceProblem, intel, intelProblem, orderProblem, placeOrder, smuggle, smuggleProblem } from './systems/underground';
import { answer as answerRoot, assassinate as rootKill, assassinateProblem as rootKillProblem, coup, coupProblem, found as foundRoot, foundProblem as rootFoundProblem, informOn, informProblem, offerFor, probe, probeProblem, quit as quitRoot, quitProblem as rootQuitProblem, recruit as rootRecruit, recruitProblem as rootRecruitProblem, type RootAnswer } from './systems/root';
import { atLarge, atone, atoneProblem, bandOf, bandProblem, defect, defectProblem, handOver, handOverProblem, joinBand, leaveBand, letGo, lieLow, refugeProblem, seekRefuge, shadowProblem, shadowWork } from './systems/rogue';
import { naturalize, naturalizeProblem } from './systems/nationality';
import { acceptsPeace, declareWar, endWar, foundInstitution, foundVillage, institutionProblem, nationById, researchProblem, startResearch, villageProblem, warProblem, warOf } from './systems/civics';
import { challenge, challengeProblem, decree, decreeProblem, petition, petitionProblem, declareIndependence, independenceProblem, payShortfall, villageFunding } from './systems/rise';
import { accepts, answerMission, answerPeaceOffer, foeOf, leaveLord, liveMission, liveOffer, makePeace, PEACE, tearProblem, tearTreaty, termsProblem } from './systems/envoys';
import { allianceProblem, allyOf, breakAlliance, formAlliance } from './systems/alliances';
import { annex, annexProblem, freeVassal, submit, vassalProblem, yields } from './systems/vassal';
import { beginStudy, studyProblem } from './systems/study';
import { abandonProject, abandonProblem, answerProblem, answerProject, startProblem, startProject } from './systems/projects';
import { confront, confrontProblem, explore, exploreProblem, heldBy, power, scrollProblem, studyScroll } from './systems/supernatural';
import { endPact, makePact, offer, offeringProblem, pactProblem } from './systems/pacts';
import { closeRealm, enterProblem, enterRealm } from './systems/realms';
import { effectsProblem, resolveChoice } from './systems/rules';
import { lifeOption } from './life';
import { childhoodMonth, lifeProblem, moot, occasions, ROAM_AGE, settle, wayside } from './systems/life';
import { storyStep } from './story';
import { attemptTest, follow, lapse, storyFight, storyProblem } from './systems/story';
import { heirsOf, takeControl } from './systems/death';
import { MATCH_BOARDS, type MatchBoard, contestProblem, playMatch } from './systems/rank-match';
import { answerChallenge, FEUD, gather, hireCost, liveChallenge, myCandidates, summon } from './systems/feud';
import { answerDuty, commands, DUTY, dutyChoices, liveCall } from './systems/duty';
import { answer, BRANCH, branchOf, choices, COUNCIL, found, foundProblem, inviteProblem, join, merge, motionMoot, takeOver, type Choice } from './systems/branch';
import { isElder, settleCharge, wishProblem } from './systems/legacy';
import { ninjaRankFor, settleDeeds } from './systems/ninja';
import { AVERAGE, midCap, settleBody, TALENTS, TRAITS, type Trait } from './systems/talent';
import { buryMembers } from './systems/bury';

export type Command =
  | { type: 'train'; skill: Skill; months: number; intense: boolean }
  | { type: 'travel'; to: string }
  | { type: 'rest'; months: number }
  | { type: 'drill'; arm: Arm; months: number }
  | { type: 'forge'; item: GearId; make?: Make }
  | { type: 'openWorkshop' }
  | { type: 'closeWorkshop' }
  | { type: 'takeApprentice'; target: number }
  | { type: 'dismissApprentice'; target: number }
  | { type: 'joinWorkshop'; master: number }
  | { type: 'leaveWorkshop' }
  | { type: 'deviseSecret'; item: GearId }
  | { type: 'passSecret'; secret: string; target: number }
  | { type: 'buyGood'; good: GoodId }
  | { type: 'nourish'; good: Tonic }
  | { type: 'sellGood'; good: GoodId }
  | { type: 'gather'; good: GoodId }
  | { type: 'openMine'; settlement: string; good: GoodId }
  | { type: 'embargo'; nation: string; on: boolean }
  | { type: 'commission'; item: GearId; crafter: number; make?: Make }
  | { type: 'answerBid'; accept: boolean }
  | { type: 'nameWork'; artifact: string; name: string }
  | { type: 'buyGear'; item: GearId }
  | { type: 'sellGear'; item: GearId }
  | { type: 'giveGear'; item: GearId; to: number }
  | { type: 'equip'; item: GearId }
  | { type: 'unequip'; item: GearId }
  | { type: 'setLoot'; loot: LootChoice }
  | { type: 'scout'; target: number }
  | { type: 'claimSpoils'; from: number; gear: GearId[]; coins: boolean; artifacts: string[] }
  | { type: 'teach'; student: number; skill: Skill; technique?: string }
  | { type: 'requestLesson'; teacher: number; skill: Skill; technique?: string }
  | { type: 'cancelActivity' }
  | { type: 'spendTime'; target: number }
  | { type: 'proposePartner'; target: number }
  | { type: 'giveGift'; target: number }
  | { type: 'trainTogether'; target: number }
  | { type: 'matchmake' }
  | { type: 'endPartner' }
  | { type: 'setWilling'; willing: boolean }
  | { type: 'acceptContract'; contract: string }
  | { type: 'withdrawContract'; contract: string }
  | { type: 'pursueContract' }
  | { type: 'abandonContract' }
  | { type: 'createContract'; settlement: string; goal: { kind: 'courier' | 'patrol'; province: string } | { kind: 'deliver'; resource: 'food' | 'materials'; quantity: number; from: string } | Exclude<ContractGoal, { kind: 'courier' | 'patrol' | 'deliver' }>; reward: number; months: number }
  | { type: 'transfer'; from: string; to: string; resource: Resource; amount: number }
  | { type: 'delegate'; to: number; settlement: string; permissions: Permission[]; months: number }
  | { type: 'revoke'; delegation: string }
  | { type: 'resign' }
  | { type: 'takeRole'; institution: string; slot: number }
  | { type: 'fight'; mode: CombatMode; objective: Objective; allies: number[]; enemies: number[] }
  | { type: 'setOrders'; orders: Order[] }
  | { type: 'rehearse'; combo: string; partners: number[] }
  | { type: 'squadInvite'; target: number }
  | { type: 'squadAsk'; leader: number }
  | { type: 'squadAnswer'; accept: boolean }
  | { type: 'setFocus'; pupil: number; skill: Skill }
  | { type: 'accompany'; pupil: number }
  | { type: 'takeHeir'; pupil: number }
  | { type: 'dropPupil'; pupil: number }
  | { type: 'breakthrough'; choice: BreakthroughChoice }
  | { type: 'squadLeave' }
  | { type: 'squadDismiss'; member: number }
  | { type: 'squadDrill'; skill: Skill }
  | { type: 'squadCaution'; on: boolean }
  | { type: 'examAnswer'; join?: boolean; show?: boolean; keep?: boolean; judge?: 'strict' | 'normal' | 'lenient' }
  | { type: 'festival'; choice: FestivalChoice }
  | { type: 'peaceTerms'; terms: PeaceTerms }
  | { type: 'answerPeace'; accept: boolean }
  | { type: 'peaceMission'; choice: 'go' | 'decline' }
  | { type: 'tearTreaty'; target: string }
  | { type: 'escape' }
  | { type: 'release'; captive: number }
  | { type: 'ransom'; captive: number }
  | { type: 'persuade'; captive: number }
  | { type: 'barter'; captive: number; technique: string }
  | { type: 'buyFreedom' }
  | { type: 'surrender' }
  | { type: 'treat'; patient: number; target: TreatTarget }
  | { type: 'seekCare'; healer: number; target: TreatTarget }
  | { type: 'relayHealerLocation'; recipientId: number; healerId: number; expectedEvidence: RelayEvidence }
  | { type: 'clinic'; price: ClinicPrice }
  | { type: 'graft'; surgeon: number; donor: number }
  | { type: 'venom'; on: boolean }
  /** master 为 null 是照医书研习。 */
  | { type: 'studyArt'; art: string; master: number | null }
  | { type: 'teachArt'; student: number; art: string }
  | { type: 'qualify'; career: CareerId }
  | { type: 'seekOffice'; settlement: string }
  | { type: 'seekKage'; nation: string }
  | { type: 'naturalize' }
  | { type: 'defect' }
  | { type: 'gangHunt'; beast: number; keep: number | null }
  | { type: 'gangBuyBeast'; accept: boolean }
  | { type: 'gangJoin'; gang: number }
  | { type: 'gangLeave' }
  | { type: 'gangFound' }
  | { type: 'gangRecruit'; person: number }
  | { type: 'gangExpel'; person: number }
  | { type: 'gangManage'; aim?: GangAim; split?: number; base?: string }
  | { type: 'gangSend'; job: GangJob; target: number }
  | { type: 'gangJob'; slot: number }
  | { type: 'gangRefuse' }
  | { type: 'gangAttack'; gang: number }
  | { type: 'gangReport'; gang: number }
  | { type: 'gangSuppress'; gang: number }
  | { type: 'gangTolerate'; gang: number; on: boolean }
  | { type: 'gangHire'; gang: number; job: GangJob; target: number }
  | { type: 'blackSell'; item: GearId }
  | { type: 'blackBuy'; good: GoodId }
  | { type: 'blackIntel'; target: number }
  | { type: 'blackScroll'; art: KinId }
  | { type: 'blackOrder'; job: 'kill' | 'kidnap'; target: number }
  | { type: 'kinRequest' }
  | { type: 'kinSteal' }
  | { type: 'kinRead' }
  | { type: 'kinStudy'; art: KinId }
  | { type: 'kinMaster'; art: KinId; master: number }
  | { type: 'kinPractice'; art: KinId }
  | { type: 'kinArm'; art: KinId; on: boolean }
  | { type: 'kinBan'; art: KinId; allow: boolean }
  | { type: 'kinDrain'; victim: number | null }
  | { type: 'kinRitual'; own: boolean }
  | { type: 'kinWither' }
  | { type: 'kinTransfer'; victim: number | null }
  | { type: 'kinSubstitute'; victim: number | null }
  | { type: 'kinRaise'; body: number }
  | { type: 'kinSummon'; body: number; boon: KinBoon; victim: number | null }
  | { type: 'rootFound'; aim: RootAim }
  | { type: 'rootAnswer'; reply: RootAnswer }
  | { type: 'rootRecruit'; person: number }
  | { type: 'startProject'; project: ProjectId; name?: string }
  | { type: 'abandonProject'; project: ProjectId }
  | { type: 'answerProject'; project: ProjectId; bold: boolean }
  | { type: 'rootAssassinate'; target: number }
  | { type: 'rootCoup' }
  | { type: 'rootInform' }
  | { type: 'rootQuit' }
  | { type: 'rootProbe'; person: number }
  | { type: 'spyStart'; settlement: string; aim: SpyAim }
  | { type: 'spyStep'; approach: SpyApproach }
  | { type: 'spyBlown'; how: spy.Escape }
  | { type: 'spyAbort' }
  | { type: 'spySweep' }
  | { type: 'spySuspect'; target: number; how: 'arrest' | 'report' }
  | { type: 'spyVerdict'; target: number; how: 'exchange' | 'execute' }
  | { type: 'turnAnswer'; accept: boolean }
  | { type: 'turnPass' }
  | { type: 'turnLeave'; confess: boolean }
  | { type: 'anbuApply' }
  | { type: 'anbuAnswer'; accept: boolean }
  | { type: 'anbuExecute'; slot: number }
  | { type: 'anbuRefuse' }
  | { type: 'anbuQuit' }
  | { type: 'anbuRecruit'; person: number }
  | { type: 'anbuDismiss'; person: number }
  | { type: 'anbuCaptain'; person: number }
  | { type: 'anbuDirect'; on: boolean }
  | { type: 'anbuSend'; person: number; kind: AnbuKind; target: number }
  | { type: 'shadowWork' }
  | { type: 'lieLow'; on: boolean }
  | { type: 'seekRefuge' }
  | { type: 'atone' }
  | { type: 'joinBand'; other: number }
  | { type: 'leaveBand' }
  | { type: 'handOver'; captive: number }
  | { type: 'huntBeast'; beast: number; allies: number[]; host: number }
  | { type: 'extractBeast'; captive: number; host: number }
  | { type: 'tameBeast' }
  | { type: 'volunteerHost' }
  | { type: 'answerSeal'; accept: boolean }
  | { type: 'declareIndependence'; settlement: string }
  | { type: 'foundVillage'; parent: string; province: string; governor: number }
  | { type: 'foundInstitution'; settlement: string; blueprint: string }
  | { type: 'research'; institution: string; knowledge: string }
  | { type: 'schoolFound'; settlement: string }
  | { type: 'schoolClose'; settlement: string }
  | { type: 'schoolMajor'; settlement: string; skill: SchoolSkill }
  | { type: 'schoolHire'; settlement: string; teacher: number }
  | { type: 'schoolDismiss'; settlement: string; teacher: number }
  | { type: 'schoolApply'; settlement: string }
  | { type: 'schoolQuit' }
  | { type: 'hospitalFound'; settlement: string }
  | { type: 'hospitalOpen' }
  /** owner 为 null 是公立医院。 */
  | { type: 'hospitalClose'; settlement: string; owner: number | null }
  | { type: 'hospitalHire'; settlement: string; owner: number | null; doctor: number }
  | { type: 'hospitalDismiss'; settlement: string; owner: number | null; doctor: number }
  | { type: 'hospitalApply'; settlement: string; owner: number | null }
  | { type: 'hospitalQuit' }
  | { type: 'brew'; potion: PotionId }
  | { type: 'usePotion'; potion: PotionId; target: number }
  | { type: 'sellPotion'; potion: PotionId }
  | { type: 'hospitalFund'; fund: SchoolFund }
  /** medic 为 null 是请医忍离队。 */
  | { type: 'squadMedic'; medic: number | null }
  | { type: 'schoolPolicy'; policy: SchoolPolicy }
  | { type: 'declareWar'; target: string }
  | { type: 'proposePeace' }
  | { type: 'proposeAlliance'; target: string }
  | { type: 'decreeCustom'; kind: CustomKind; to: Customs[CustomKind] }
  | { type: 'setTax'; rate: TaxRate }
  | { type: 'borrow'; account: Account; lender: Lender; amount: number; pledge?: Pledge }
  | { type: 'repay'; loan: string; amount: number }
  | { type: 'lend'; account: Account; amount: number }
  | { type: 'petitionCustom'; nation: string; kind: CustomKind; to: Customs[CustomKind] }
  | { type: 'breakAlliance' }
  | { type: 'proposeVassal'; target: string }
  | { type: 'seekProtector'; target: string }
  | { type: 'annexVassal'; target: string }
  | { type: 'releaseVassal'; target: string }
  | { type: 'breakVassal' }
  | { type: 'explore'; ruin: string; bold: boolean }
  | { type: 'confront'; creature: string; slay: boolean }
  | { type: 'offerPact'; kind: string; patron: string; settlement: string }
  | { type: 'breakPact' }
  | { type: 'summonApprentice'; master: number }
  | { type: 'summonSeek'; family: string }
  | { type: 'summonTend' }
  | { type: 'wayApprentice'; master: number }
  | { type: 'wayPractice' }
  | { type: 'puppetBuild' }
  | { type: 'puppetRepair' }
  | { type: 'wardRaise' }
  | { type: 'kinSeal'; target: number }
  | { type: 'rogueTrack'; target: number }
  | { type: 'bladeApply' }
  | { type: 'bladeReturn' }
  | { type: 'bladeSeek' }
  | { type: 'bladeRebuild' }
  | { type: 'clanSecretAsk'; clan: string }
  | { type: 'clanScrollSteal'; clan: string }
  | { type: 'sageTrain' }
  | { type: 'setRenew'; renew: boolean }
  | { type: 'study'; knowledge: string }
  | { type: 'dropStudy' }
  | { type: 'studyScroll' }
  | { type: 'offering'; patron: string }
  | { type: 'giveArtifact'; artifact: string; to: number }
  | { type: 'enterRealm'; realm: string }
  | { type: 'leaveRealm' }
  | { type: 'ruleChoice'; choice: string; option: string }
  | { type: 'lifeChoice'; choice: string; option: string }
  | { type: 'storyChoice'; step: string; option: string }
  | { type: 'storyAttempt'; step: string }
  | { type: 'storyDrop' }
  | { type: 'retire'; successor: number | null }
  | { type: 'setHeir'; heir: number | null }
  | { type: 'setWill'; wish: Wish | null }
  | { type: 'foundBranch' }
  | { type: 'inviteBranch'; target: number }
  | { type: 'dissolveBranch' }
  | { type: 'claimClan'; accept: boolean }
  | { type: 'council'; choice: Choice }
  | { type: 'joinClanGuest'; clan: string }
  | { type: 'leaveClanGuest' }
  | { type: 'challengeElder'; target: number }
  | { type: 'backElder'; target: number }
  | { type: 'forceLeader' }
  | { type: 'standLeader' }
  | { type: 'voteLeader'; target: number }
  | { type: 'askClanArt' }
  | { type: 'foundClan'; technique: string }
  | { type: 'clanAlly'; clan: string }
  | { type: 'clanAllyEnd' }
  | { type: 'clanWar'; clan: string }
  | { type: 'clanPeace' }
  | { type: 'clanFight' }
  | { type: 'buildIndustry'; kind: IndustryKind }
  | { type: 'staffIndustry'; kind: IndustryKind; target: number }
  | { type: 'setClanBudget'; budget: ClanBudget }
  | { type: 'donateClan'; amount: number }
  | { type: 'clanMine'; good: GoodId }
  | { type: 'clanGift'; clan: string }
  | { type: 'clanLend'; account: Account; amount: number }
  | { type: 'clanLoanAnswer'; grant: boolean }
  | { type: 'clanSabotage'; clan: string }
  | { type: 'warDuty'; choice: DutyChoice; formation?: Formation }
  | { type: 'warStrategy'; strategy: Strategy }
  | { type: 'answerChallenge'; accept: boolean; helpers: number[] }
  | { type: 'rankChallenge'; target: number; board: MatchBoard }
  | { type: 'assist'; policy: AssistPolicy }
  | { type: 'sandbox'; lifespanBP: number; manualBirth: boolean }
  | { type: 'sandboxBirth'; parents: number[] }
  | { type: 'selectStart'; person: number }
  | { type: 'observe' }
  | { type: 'createProtagonist'; protagonist: Protagonist };

export type Protagonist =
  | { mode: 'random'; couple: number | null }
  | { mode: 'child'; couple: number | null }
  | { mode: 'balanced' | 'unrestricted'; name: string; clan: string; age: number; talent: Record<Skill | Trait, number>; skills: Partial<Record<Skill, number>>; bloodline: string | null };

export type CommandType = Command['type'];
type Of<T extends CommandType> = Extract<Command, { type: T }>;
interface Spec<T extends CommandType> {
  /** 返回拒绝码；null 表示可以执行。必须是纯函数，界面用它决定按钮是否可用。 */
  check: (sim: Sim, command: Of<T>, actor: Person) => string | null;
  apply: (sim: Sim, command: Of<T>, actor: Person) => void;
  /** 不需要受控角色（起点选择、沙盒等）。 */
  anyone?: true;
  /** 被俘或在灵界时也能执行。 */
  always?: true;
}

const range = (value: number, min: number, max: number): boolean => Number.isInteger(value) && value >= min && value <= max;
const exists = (sim: Sim, id: number): Person | undefined => sim.w.people[id];
const near = (sim: Sim, actor: Person, id: number): Person | null => {
  const person = exists(sim, id);
  return person !== undefined && person.died === null && person.id !== actor.id && person.loc === actor.loc && !inRealm(person) && !traveling(person) ? person : null;
};
/** 送礼和结伴练功：两个成年人都在场，这个月还没与人往来。 */
const companyProblem = (sim: Sim, actor: Person, target: number): string | null => {
  const other = near(sim, actor, target);
  if (other === null || !present(other) || !present(actor)) return 'CHARACTER_UNAVAILABLE';
  if (sim.age(actor) < MARRIAGE_AGE || sim.age(other) < MARRIAGE_AGE) return 'COMPANY_AGE';
  return actor.mingled === sim.w.month ? 'ALREADY_ACTED' : null;
};
const office = (sim: Sim, actor: Person) => sim.w.offices.find((item) => item.holder === actor.id);
export const ruledNation = (sim: Sim, actor: Person) => sim.w.nations.find((nation) => nation.ruler === actor.id);
const withPupil = (sim: Sim, id: number, then: (pupil: Person) => string | null): string | null => {
  const pupil = sim.w.people[id];
  return pupil === undefined || pupil.died !== null ? 'CHARACTER_UNAVAILABLE' : then(pupil);
};
const schoolChiefProblem = (sim: Sim, actor: Person, settlement: string): string | null =>
  schoolAt(sim, settlement) === undefined ? 'SCHOOL_GONE' : office(sim, actor)?.settlement !== settlement ? 'NO_AUTHORITY' : null;
const atStart = (sim: Sim): string | null => (sim.w.month !== sim.w.startMonth || sim.w.player.chosen ? 'START_CLOSED' : null);

export const CREATION_POINTS = 100;
/** 平衡自定里，天赋每高出 B 一档要花的点数。低于 B 不返点。 */
export const GRADE_COST = 8;
/** 从童年开局时的年纪，六岁。 */
export const CHILD_START = 72;
export function creationCost(input: Extract<Protagonist, { mode: 'balanced' | 'unrestricted' }>): number {
  let points = 0;
  for (const key of [...SKILLS, ...TRAITS]) points += Math.max(0, input.talent[key] - AVERAGE) * GRADE_COST;
  for (const skill of SKILLS) points += Math.ceil((input.skills[skill] ?? 0) / 10);
  return points + (input.bloodline === null ? 0 : 20);
}

export const eligibleCouples = (sim: Sim) => sim.w.couples.filter((couple) => [couple.a, couple.b].every((id) => {
  const person = sim.person(id);
  return present(person) && sim.age(person) >= MARRIAGE_AGE && sim.age(person) <= 540;
}) && sim.person(couple.a).loc === sim.person(couple.b).loc);

function control(sim: Sim, person: Person): void {
  sim.w.player.id = person.id;
  sim.w.player.chosen = true;
  Object.assign(sim.w.player, { heir: null, will: null, charge: null });
  person.willing = false;
  sim.emit('protagonist', [person.id], {}, 3);
}

/** 拜师学一门医术，占两人两个月。 */
function apprentice(sim: Sim, master: Person, learner: Person, art: string): void {
  startTeaching(sim, master, learner, 'medicine', undefined, MEDICAL.masterMonths);
  (learner.activity as Extract<Person['activity'], { kind: 'learn' }>).art = art;
}

const hospitalOf = (sim: Sim, settlement: string, owner: number | null): Hospital | undefined =>
  hospitalsOf(sim).find((item) => item.settlement === settlement && (item.owner ?? null) === owner);
/** 公立医院归当地主事，私人医馆归馆主。 */
const hospitalChiefProblem = (sim: Sim, actor: Person, settlement: string, owner: number | null): string | null => {
  if (hospitalOf(sim, settlement, owner) === undefined) return 'HOSPITAL_GONE';
  return (owner === null ? office(sim, actor)?.settlement === settlement : owner === actor.id) ? null : 'NO_AUTHORITY';
};

const specs: { [T in CommandType]: Spec<T> } = {
  festival: {
    check: (sim, { choice }, actor) => festivalProblem(sim, actor, choice),
    apply: (sim, { choice }, actor) => joinFestival(sim, actor, choice),
  },
  train: {
    check: (_sim, { months, intense }, actor) => {
      if (!interruptible(actor)) return 'CHARACTER_BUSY';
      if (!range(months, 1, 24)) return 'INVALID_VALUE';
      if (actor.energy < (intense ? INTENSE_ENERGY : TRAIN_ENERGY)) return 'INSUFFICIENT_ENERGY';
      return intense && actor.coins < 1 ? 'INSUFFICIENT_COINS' : null;
    },
    apply: (_sim, { skill, months, intense }, actor) => startTraining(actor, skill, months, intense),
  },
  travel: {
    check: (sim, { to }, actor) => (!interruptible(actor) ? 'CHARACTER_BUSY' : actor.loc === to ? 'ALREADY_HERE' : sim.minor(actor) && sim.age(actor) < ROAM_AGE ? 'TOO_YOUNG' : findPath(sim.c, actor.loc, to) === null ? 'NO_ROUTE' : null),
    apply: (sim, { to }, actor) => startTravel(sim, actor, to),
  },
  rest: {
    check: (_sim, { months }, actor) => (!interruptible(actor) ? 'CHARACTER_BUSY' : range(months, 1, 12) ? null : 'INVALID_VALUE'),
    apply: (_sim, { months }, actor) => void (actor.activity = { kind: 'rest', left: months, total: months }),
  },
  squadInvite: {
    check: (sim, { target }, actor) => {
      const other = exists(sim, target);
      if (other === undefined) return 'CHARACTER_UNAVAILABLE';
      return joinProblem(sim, actor, other) ?? (willing(sim, other, actor) ? null : 'SQUAD_UNWILLING');
    },
    apply: (sim, { target }, actor) => joinSquad(sim, actor, sim.person(target)),
  },
  squadAsk: {
    check: (sim, { leader }, actor) => {
      const other = exists(sim, leader);
      if (other === undefined) return 'CHARACTER_UNAVAILABLE';
      return joinProblem(sim, other, actor) ?? (willing(sim, other, actor) ? null : 'SQUAD_UNWILLING');
    },
    apply: (sim, { leader }, actor) => joinSquad(sim, sim.person(leader), actor),
  },
  setFocus: {
    check: (sim, { pupil, skill }, actor) => (!SKILLS.includes(skill) ? 'INVALID_VALUE' : withPupil(sim, pupil, (other) => focusProblem(sim, actor, other))),
    apply: (sim, { pupil, skill }, actor) => setFocus(sim, actor, sim.person(pupil), skill),
  },
  accompany: {
    check: (sim, { pupil }, actor) => withPupil(sim, pupil, (other) => accompanyProblem(sim, actor, other)),
    apply: (sim, { pupil }, actor) => accompany(sim, actor, sim.person(pupil)),
  },
  takeHeir: {
    check: (sim, { pupil }, actor) => withPupil(sim, pupil, (other) => heirProblem(sim, actor, other)),
    apply: (sim, { pupil }, actor) => takeHeir(sim, actor, sim.person(pupil)),
  },
  dropPupil: {
    check: (sim, { pupil }, actor) => (bondOf(sim, pupil)?.mentor === actor.id ? null : 'PUPIL_NO_FOCUS'),
    apply: (sim, { pupil }) => dropBond(sim, pupil),
  },
  breakthrough: {
    check: (sim, { choice }, actor) => {
      const moment = sim.w.breakthrough;
      if (moment === undefined || (moment.pupil !== actor.id && moment.mentor !== actor.id)) return 'NO_BREAKTHROUGH';
      return ['push', 'talk', 'wait'].includes(choice) ? null : 'INVALID_VALUE';
    },
    apply: (sim, { choice }) => answerBreakthrough(sim, choice),
  },
  squadAnswer: {
    check: (sim, _command, actor) => {
      const offer = sim.w.squadOffer;
      return offer !== undefined && (offer.kind === 'invite' ? offer.to : offer.from) === actor.id ? null : 'SQUAD_NO_OFFER';
    },
    apply: (sim, { accept }) => answerOffer(sim, accept),
  },
  squadLeave: {
    check: (sim, _command, actor) => (squadJoined(sim, actor.id) === undefined ? 'NO_SQUAD' : null),
    apply: (sim, _command, actor) => {
      const squad = squadJoined(sim, actor.id)!;
      sim.relate(squad.leader, actor.id, { trust: -100 });
      leaveSquad(sim, squad, actor.id, 'quit');
    },
  },
  squadDismiss: {
    check: (sim, { member }, actor) => (squadLedBy(sim, actor.id)?.members.some((item) => item.id === member) ? null : 'NO_SQUAD'),
    apply: (sim, { member }, actor) => {
      sim.relate(member, actor.id, { trust: -200 });
      leaveSquad(sim, squadLedBy(sim, actor.id)!, member, 'dismissed');
    },
  },
  squadDrill: {
    check: (sim, _command, actor) => {
      if (squadLedBy(sim, actor.id) === undefined) return 'NO_SQUAD';
      if (!interruptible(actor)) return 'CHARACTER_BUSY';
      if (actor.energy < TRAIN_ENERGY) return 'INSUFFICIENT_ENERGY';
      return drillable(sim, actor).some((person) => person.energy >= TRAIN_ENERGY) ? null : 'PARTNER_UNAVAILABLE';
    },
    apply: (sim, { skill }, actor) => {
      for (const person of [actor, ...drillable(sim, actor).filter((item) => item.energy >= TRAIN_ENERGY)]) startTraining(person, skill, 1, false, true);
    },
  },
  squadCaution: {
    always: true,
    check: (sim, _command, actor) => (squadLedBy(sim, actor.id) === undefined ? 'NO_SQUAD' : null),
    apply: (sim, { on }, actor) => void (squadLedBy(sim, actor.id)!.cautious = on),
  },
  examAnswer: {
    check: (sim, { join }, actor) => {
      const live = liveAsk(sim);
      if (live === null || live.person.id !== actor.id) return 'EXAM_NO_ASK';
      // 头一回报名要腾得出身子。
      return live.role === 'entrant' && join !== false && actor.activity?.kind !== 'exam' && !interruptible(actor) ? 'CHARACTER_BUSY' : null;
    },
    apply: (sim, { join, show, keep, judge }) => answerExam(sim, { join, show, keep, judge }),
  },
  drill: {
    check: (_sim, { arm, months }, actor) => (!interruptible(actor) ? 'CHARACTER_BUSY' : !ARMS.includes(arm) || !range(months, 1, 24) ? 'INVALID_VALUE' : actor.energy < TRAIN_ENERGY ? 'INSUFFICIENT_ENERGY' : null),
    apply: (_sim, { arm, months }, actor) => void (actor.activity = { kind: 'drill', arm, left: months, total: months }),
  },
  openWorkshop: {
    check: (sim, _command, actor) => openProblem(sim, actor),
    apply: (sim, _command, actor) => openShop(sim, actor),
  },
  closeWorkshop: {
    always: true,
    check: (sim, _command, actor) => (workshopOf(sim, actor.id) === undefined ? 'SHOP_NONE' : null),
    apply: (sim, _command, actor) => closeShop(sim, actor.id),
  },
  takeApprentice: {
    check: (sim, { target }, actor) => {
      const other = near(sim, actor, target);
      if (other === null) return 'PARTNER_UNAVAILABLE';
      return apprenticeProblem(sim, actor, other) ?? (wouldJoin(sim, other, actor) ? null : 'TEACHER_UNWILLING');
    },
    apply: (sim, { target }, actor) => takeApprentice(sim, actor, sim.person(target)),
  },
  dismissApprentice: {
    always: true,
    check: (sim, { target }, actor) => (workshopOf(sim, actor.id)?.apprentices.includes(target) === true ? null : 'PARTNER_UNAVAILABLE'),
    apply: (sim, { target }) => leaveShop(sim, target),
  },
  joinWorkshop: {
    check: (sim, { master }, actor) => {
      const other = near(sim, actor, master);
      if (other === null) return 'PARTNER_UNAVAILABLE';
      return apprenticeProblem(sim, other, actor) ?? (sim.relation(other.id, actor.id).trust >= 0 ? null : 'TEACHER_UNWILLING');
    },
    apply: (sim, { master }, actor) => takeApprentice(sim, sim.person(master), actor),
  },
  leaveWorkshop: {
    always: true,
    check: (sim, _command, actor) => (masterOf(sim, actor.id) === undefined ? 'SHOP_NONE' : null),
    apply: (sim, _command, actor) => leaveShop(sim, actor.id),
  },
  deviseSecret: {
    check: (sim, { item }, actor) => deviseProblem(sim, actor, item),
    apply: (sim, { item }, actor) => devise(sim, actor, item),
  },
  passSecret: {
    check: (sim, { secret, target }, actor) => {
      const other = near(sim, actor, target);
      return other === null ? 'PARTNER_UNAVAILABLE' : passProblem(sim, actor, secret, other);
    },
    apply: (sim, { secret, target }, actor) => passSecret(sim, actor, secret, sim.person(target)),
  },
  nourish: {
    check: (sim, { good }, actor) => nourishProblem(sim, actor, good),
    apply: (sim, { good }, actor) => nourish(sim, actor, good),
  },
  clanMine: {
    check: (sim, { good }, actor) => clanMineProblem(sim, actor, good),
    apply: (sim, { good }, actor) => openClanMine(sim, actor.clan!, good),
  },
  buyGood: {
    check: (sim, { good }, actor) => buyGoodProblem(sim, actor, good),
    apply: (sim, { good }, actor) => buyGood(sim, actor, good),
  },
  sellGood: {
    check: (sim, { good }, actor) => sellGoodProblem(sim, actor, good),
    apply: (sim, { good }, actor) => sellGood(sim, actor, good),
  },
  gather: {
    check: (sim, { good }, actor) => (!interruptible(actor) ? 'CHARACTER_BUSY' : gatherProblem(sim, actor, good)),
    apply: (_sim, { good }, actor) => void (actor.activity = { kind: 'gather', good, left: SUPPLY.gatherMonths, total: SUPPLY.gatherMonths }),
  },
  openMine: {
    check: (sim, { settlement, good }, actor) => mineProblem(sim, actor, settlement, good),
    apply: (sim, { settlement, good }) => openMine(sim, settlement, good),
  },
  embargo: {
    check: (sim, { nation }, actor) => embargoProblem(sim, actor, nation),
    apply: (sim, { nation, on }, actor) => setEmbargo(sim, actor, nation, on === true),
  },
  forge: {
    check: (sim, { item, make }, actor) => forgeProblem(sim, actor, item, actor, GEAR_IDS.includes(item) ? selfFee(sim, actor, item) : 0, make),
    apply: (sim, { item, make }, actor) => forge(sim, actor, item, make),
  },
  commission: {
    check: (sim, { item, crafter, make }, actor) => {
      if (!GEAR_IDS.includes(item)) return 'INVALID_VALUE';
      if (sim.age(actor) < BUY_AGE) return 'TOO_YOUNG';
      const maker = near(sim, actor, crafter);
      if (maker === null || !present(actor) || !craftersFor(sim, actor, item).includes(maker)) return 'CRAFTER_UNAVAILABLE';
      const price = orderCost(sim, actor, item);
      // 工钱交货时付，下单时手上要拿得出。
      return actor.coins < price.fee + price.wage ? 'INSUFFICIENT_COINS' : forgeProblem(sim, maker, item, actor, price.fee, make);
    },
    apply: (sim, { item, crafter, make }, actor) => order(sim, sim.person(crafter), actor, item, orderCost(sim, actor, item), make),
  },
  answerBid: {
    check: (sim, { accept }, actor) => {
      const { bid } = sim.w;
      if (bid === undefined || !bidOpen(sim)) return 'CHOICE_GONE';
      return accept ? forgeProblem(sim, actor, bid.item, sim.person(bid.client), bidPay(sim, sim.person(bid.client), bid.item).fee) : null;
    },
    apply: (sim, { accept }, actor) => {
      const bid = sim.w.bid!;
      delete sim.w.bid;
      if (accept) order(sim, actor, sim.person(bid.client), bid.item, bidPay(sim, sim.person(bid.client), bid.item));
    },
  },
  nameWork: {
    always: true,
    check: (sim, { artifact, name }, actor) => {
      const found = sim.w.artifacts.find((item) => item.id === artifact)?.forged;
      if (found === undefined || found.namer !== actor.id) return 'ARTIFACT_NOT_HELD';
      return typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= 8 ? null : 'INVALID_VALUE';
    },
    apply: (sim, { artifact, name }) => {
      const found = sim.w.artifacts.find((item) => item.id === artifact)!.forged!;
      found.name = name.trim();
      delete found.namer;
    },
  },
  buyGear: {
    check: (sim, { item }, actor) => (!GEAR_IDS.includes(item) ? 'INVALID_VALUE' : sim.age(actor) < BUY_AGE ? 'TOO_YOUNG' : sim.mainSettlement(actor.loc) === undefined || !present(actor) ? 'GEAR_NO_SHOP'
      : GEAR[item].craftOnly ? 'GEAR_CRAFT_ONLY' : actor.coins < gearPrice(sim, actor, item) ? 'INSUFFICIENT_COINS' : null),
    apply: (sim, { item }, actor) => {
      const paid = gearPrice(sim, actor, item);
      actor.coins -= paid;
      sim.mainSettlement(actor.loc)!.stock.coins += paid;
      receive(actor, item);
      sim.emit('gear_bought', [actor.id], { item }, 1);
    },
  },
  sellGear: {
    check: (sim, { item }, actor) => {
      if (!owned(actor).includes(item)) return 'GEAR_NOT_HELD';
      const town = sim.mainSettlement(actor.loc);
      return town === undefined || !present(actor) || town.stock.coins < resalePrice(sim, actor, item) ? 'GEAR_NO_BUYER' : null;
    },
    apply: (sim, { item }, actor) => {
      const paid = resalePrice(sim, actor, item);
      remove(actor, item);
      sim.mainSettlement(actor.loc)!.stock.coins -= paid;
      actor.coins += paid;
      sim.emit('gear_sold', [actor.id], { item, paid }, 1);
    },
  },
  giveGear: {
    check: (sim, { item, to }, actor) => (!owned(actor).includes(item) ? 'GEAR_NOT_HELD' : near(sim, actor, to) === null ? 'CHARACTER_UNAVAILABLE' : null),
    apply: (sim, { item, to }, actor) => {
      const make = { ...actor.gear.make };
      remove(actor, item);
      receive(sim.person(to), item);
      passMake(make, sim.person(to), item);
      sim.relate(to, actor.id, { trust: GEAR[item].price * 10, affection: GEAR[item].price * 10, obligation: GEAR[item].price * 20 });
      sim.emit('gear_given', [actor.id, to], { item }, 1);
    },
  },
  equip: {
    check: (_sim, { item }, actor) => ((actor.gear.spare[item] ?? 0) === 0 ? 'GEAR_NOT_HELD' : GEAR[item].kind === 'tool' && actor.gear.pouch.length >= POUCH_LIMIT ? 'GEAR_POUCH_FULL' : null),
    apply: (_sim, { item }, actor) => {
      const make = actor.gear.make?.[item];
      remove(actor, item);
      if (make !== undefined) (actor.gear.make ??= {})[item] = make;
      // 同一栏位原来那件换下来备用。
      const worn = actor.gear.worn.find((id) => GEAR[id].slot === GEAR[item].slot);
      if (GEAR[item].kind !== 'tool' && worn !== undefined) {
        actor.gear.worn.splice(actor.gear.worn.indexOf(worn), 1);
        actor.gear.spare[worn] = (actor.gear.spare[worn] ?? 0) + 1;
      }
      receive(actor, item);
    },
  },
  unequip: {
    check: (_sim, { item }, actor) => (actor.gear.worn.includes(item) || actor.gear.pouch.includes(item) ? null : 'GEAR_NOT_HELD'),
    apply: (_sim, { item }, actor) => {
      const list = actor.gear.worn.includes(item) ? actor.gear.worn : actor.gear.pouch;
      list.splice(list.indexOf(item), 1);
      actor.gear.spare[item] = (actor.gear.spare[item] ?? 0) + 1;
    },
  },
  claimSpoils: {
    always: true,
    check: (sim, { from, gear }, actor) => {
      const spoil = sim.w.spoils.find((item) => item.taker === actor.id && item.from === from);
      if (spoil === undefined) return 'SPOILS_GONE';
      return gear.every((id) => gear.filter((item) => item === id).length <= spoil.gear.filter((item) => item === id).length) ? null : 'GEAR_NOT_HELD';
    },
    apply: (sim, { from, gear, coins, artifacts }, actor) => claim(sim, sim.w.spoils.find((item) => item.taker === actor.id && item.from === from)!, { gear, coins, artifacts }, heirsOf(sim, from)),
  },
  setLoot: {
    check: () => null,
    apply: (sim, { loot }) => void (sim.w.player.loot = { gear: loot.gear === true, coins: loot.coins === true, artifacts: loot.artifacts === true }),
  },
  scout: {
    check: (sim, { target }, actor) => scoutProblem(sim, actor, near(sim, actor, target)),
    apply: (sim, { target }, actor) => scout(sim, actor, sim.person(target)),
  },
  teach: {
    check: (sim, { student, skill, technique }, actor) => {
      const other = near(sim, actor, student);
      return other === null ? 'PARTNER_UNAVAILABLE' : teachProblem(sim, actor, other, skill, true, technique);
    },
    // 晚年授课只要一半时间。
    apply: (sim, { student, skill, technique }, actor) => {
      const months = teachingMonths(sim, actor);
      startTeaching(sim, actor, sim.person(student), skill, technique, isElder(sim, actor) ? Math.ceil(months / 2) : months);
    },
  },
  requestLesson: {
    // 指名求教时不看师父经验高低，但师父得会这一招。
    check: (sim, { teacher, skill, technique }, actor) => {
      const other = near(sim, actor, teacher);
      if (other === null) return 'PARTNER_UNAVAILABLE';
      const problem = teachProblem(sim, other, actor, skill, true, technique);
      if (problem !== null) return problem;
      return actor.coins >= lessonFee(sim, other, actor) ? null : 'TEACHER_UNWILLING';
    },
    apply: (sim, { teacher, skill, technique }, actor) => {
      const other = sim.person(teacher);
      const fee = lessonFee(sim, other, actor);
      actor.coins -= fee;
      other.coins += fee;
      startTeaching(sim, other, actor, skill, technique);
    },
  },
  cancelActivity: {
    check: (_sim, _command, actor) => (actor.activity === null ? 'NOTHING_TO_CANCEL' : null),
    apply: (sim, _command, actor) => {
      const activity = actor.activity!;
      if (activity.kind === 'teach' || activity.kind === 'learn') sim.relate(activity.kind === 'teach' ? activity.student : activity.teacher, actor.id, { trust: -100 });
      abandonActivity(sim, actor);
      voidOrders(sim);
    },
  },
  spendTime: {
    check: (sim, { target }, actor) => {
      const other = near(sim, actor, target);
      if (other === null || !present(other) || !present(actor)) return 'CHARACTER_UNAVAILABLE';
      if (actor.mingled === sim.w.month) return 'ALREADY_ACTED';
      return null;
    },
    apply: (sim, { target }, actor) => {
      const other = sim.person(target);
      const good = spendTime(sim, actor, other);
      warm(sim, actor, other);
      keptInTouch(sim, target);
      sim.emit('spent_time', [actor.id, other.id], { good });
    },
  },
  giveGift: {
    check: (sim, { target }, actor) => companyProblem(sim, actor, target) ?? (actor.coins < COURT.giftCost ? 'INSUFFICIENT_COINS' : null),
    apply: (sim, { target }, actor) => giveGift(sim, actor, sim.person(target)),
  },
  trainTogether: {
    check: (sim, { target }, actor) => companyProblem(sim, actor, target) ?? (actor.energy < COURT.trainEnergy ? 'INSUFFICIENT_ENERGY' : null),
    apply: (sim, { target }, actor) => trainTogether(sim, actor, sim.person(target)),
  },
  matchmake: { check: (sim, _command, actor) => matchProblem(sim, actor), apply: (sim, _command, actor) => matchmake(sim, actor) },
  proposePartner: {
    check: (sim, { target }, actor) => {
      const other = near(sim, actor, target);
      return other === null ? 'CHARACTER_UNAVAILABLE' : partnershipProblem(sim, actor, other);
    },
    apply: (sim, { target }, actor) => formCouple(sim, actor, sim.person(target)),
  },
  endPartner: { always: true, check: (sim, _command, actor) => (partnerOf(sim, actor.id) === null ? 'NO_PARTNER' : null), apply: (sim, _command, actor) => endCouple(sim, actor.id) },
  setWilling: { always: true, check: () => null, apply: (_sim, { willing }, actor) => void (actor.willing = willing) },
  acceptContract: {
    check: (sim, { contract }, actor) => {
      const found = sim.w.contracts.find((item) => item.id === contract);
      return found === undefined ? 'CONTRACT_GONE' : acceptProblem(sim, actor, found);
    },
    apply: (sim, { contract }, actor) => accept(sim, actor, sim.w.contracts.find((item) => item.id === contract)!),
  },
  withdrawContract: {
    check: (sim, { contract }, actor) => {
      const found = sim.w.contracts.find((item) => item.id === contract);
      if (found === undefined) return 'CONTRACT_GONE';
      if (!sim.can(actor, 'contract', found.issuer)) return 'NO_AUTHORITY';
      return found.taker === null ? null : 'CONTRACT_TAKEN';
    },
    apply: (sim, { contract }) => {
      const found = sim.w.contracts.find((item) => item.id === contract)!;
      cancelContract(sim, found, 'withdrawn');
    },
  },
  pursueContract: {
    check: (sim, _command, actor) => {
      const contract = contractOf(sim, actor.id);
      if (contract === undefined) return 'NO_CONTRACT';
      if (!interruptible(actor)) return 'CHARACTER_BUSY';
      return nextStep(sim, actor, contract) === null ? 'CONTRACT_WAITING' : null;
    },
    apply: (sim, _command, actor) => {
      const contract = contractOf(sim, actor.id)!;
      const step = nextStep(sim, actor, contract)!;
      if (step === 'work') startWork(sim, actor, contract);
      else startTravel(sim, actor, step, contract.id);
    },
  },
  abandonContract: {
    check: (sim, _command, actor) => (contractOf(sim, actor.id) === undefined ? 'NO_CONTRACT' : null),
    apply: (sim, _command, actor) => failContract(sim, contractOf(sim, actor.id)!, 'abandoned'),
  },
  createContract: {
    check: (sim, { settlement, goal, reward, months }, actor) => {
      if (!sim.can(actor, 'contract', settlement)) return 'NO_AUTHORITY';
      if (!range(reward, 1, 20) || !range(months, 1, 24)) return 'INVALID_VALUE';
      if (sim.w.contracts.length >= MAX_CONTRACTS || sim.w.contracts.filter((item) => item.issuer === settlement).length >= 8) return 'CONTRACT_CAP';
      const own = sim.settlement(settlement);
      if (goal.kind === 'deliver') {
        if (goal.from === settlement || !range(goal.quantity, 1, 50)) return 'INVALID_VALUE';
        return own.stock.coins < reward + deliveryPrice(goal.quantity) ? 'INSUFFICIENT_STOCK' : null;
      }
      if (goal.kind !== 'courier' && goal.kind !== 'patrol') {
        const offer = postings(sim, own).find((item) => postingKey(item.goal) === postingKey(goal));
        if (offer === undefined) return 'POSTING_UNAVAILABLE';
        if (reward < offer.reward) return 'REWARD_TOO_LOW';
        if (months < offer.least) return 'DEADLINE_TOO_SHORT';
      }
      if (goal.kind === 'patrol' && goal.province !== own.province) return 'INVALID_VALUE';
      if (goal.kind === 'courier' && goal.province === own.province) return 'INVALID_VALUE';
      return own.stock.coins < reward ? 'INSUFFICIENT_STOCK' : null;
    },
    apply: (sim, { settlement, goal, reward, months }, actor) => {
      // 特别的合约以此刻的实情为准，不照搬命令里写的下落与数量。
      const full: ContractGoal = goal.kind === 'deliver' ? { ...goal, price: deliveryPrice(goal.quantity), loaded: false }
        : goal.kind === 'courier' || goal.kind === 'patrol' ? { ...goal } : postings(sim, sim.settlement(settlement)).find((item) => postingKey(item.goal) === postingKey(goal))!.goal;
      createContract(sim, settlement, full, reward, months, actor.id);
    },
  },
  transfer: {
    check: (sim, { from, to, resource, amount }, actor) => {
      if (!sim.can(actor, 'spend', from)) return 'NO_AUTHORITY';
      if (from === to || !range(amount, 1, 500) || !sim.w.settlements.some((item) => item.id === to)) return 'INVALID_VALUE';
      return sim.settlement(from).stock[resource] < amount ? 'INSUFFICIENT_STOCK' : null;
    },
    apply: (sim, { from, to, resource, amount }, actor) => {
      sim.settlement(from).stock[resource] -= amount;
      sim.settlement(to).stock[resource] += amount;
      sim.emit('transfer', [actor.id], { from, to, resource, amount }, 2);
    },
  },
  delegate: {
    check: (sim, { to, settlement, permissions, months }, actor) => {
      if (office(sim, actor)?.settlement !== settlement) return 'NO_AUTHORITY';
      const other = exists(sim, to);
      if (other === undefined || other.died !== null || other.id === actor.id || sim.age(other) < ADULT) return 'CHARACTER_UNAVAILABLE';
      if (permissions.length === 0 || !range(months, 1, 60)) return 'INVALID_VALUE';
      return sim.w.delegations.some((item) => item.to === to && item.settlement === settlement) || sim.w.delegations.length >= 32 ? 'DELEGATION_EXISTS' : null;
    },
    apply: (sim, { to, settlement, permissions, months }, actor) => delegate(sim, actor, sim.person(to), settlement, permissions, months),
  },
  revoke: {
    check: (sim, { delegation }, actor) => (sim.w.delegations.some((item) => item.id === delegation && item.from === actor.id) ? null : 'NO_AUTHORITY'),
    apply: (sim, { delegation }) => void (sim.w.delegations = sim.w.delegations.filter((item) => item.id !== delegation)),
  },
  resign: {
    check: (sim, _command, actor) => (office(sim, actor) === undefined && !sim.w.institutions.some((item) => item.roles.includes(actor.id)) ? 'NO_AUTHORITY' : null),
    apply: (sim, _command, actor) => {
      for (const item of sim.w.offices) if (item.holder === actor.id) item.holder = null;
      sim.w.delegations = sim.w.delegations.filter((item) => item.from !== actor.id);
      for (const item of sim.w.institutions) item.roles = item.roles.map((id) => (id === actor.id ? null : id));
      sim.emit('resigned', [actor.id], {}, 2);
    },
  },
  takeRole: {
    check: (sim, { institution, slot }, actor) => {
      const target = sim.w.institutions.find((item) => item.id === institution);
      if (target === undefined || slot < 0 || slot >= target.roles.length) return 'INSTITUTION_GONE';
      if (sim.settlement(target.settlement).province !== actor.loc) return 'NOT_HERE';
      if (sim.age(actor) < ADULT) return 'TOO_YOUNG';
      if (sim.w.institutions.some((item) => item.roles.includes(actor.id))) return 'ROLE_HELD';
      const holder = target.roles[slot];
      if (holder === null) return null;
      const career = sim.c.get('blueprints', target.blueprint).career;
      const score = (person: Person): number => rankOf(person, career) * 100_000 + careerXp(sim, person, career);
      return score(actor) > score(sim.person(holder)) ? null : 'ROLE_CONTESTED';
    },
    apply: (sim, { institution, slot }, actor) => {
      const target = sim.w.institutions.find((item) => item.id === institution)!;
      const holder = target.roles[slot];
      if (holder !== null) sim.relate(holder, actor.id, { rivalry: 1500, trust: -300 });
      target.roles[slot] = actor.id;
      sim.emit('role_filled', [actor.id], { blueprint: target.blueprint, settlement: target.settlement, slot }, 2);
    },
  },
  fight: {
    check: (sim, { mode, objective, allies, enemies }, actor) => {
      if (actor.energy < BOUT.energy) return 'INSUFFICIENT_ENERGY';
      if (actor.injuries.some((injury) => injury.level >= 3)) return 'TOO_WEAK';
      if (mode === 'sparring' && objective !== 'defeat') return 'INVALID_VALUE';
      if (enemies.length < 1 || enemies.length > 3 || allies.length > 2 || new Set([actor.id, ...allies, ...enemies]).size !== 1 + allies.length + enemies.length) return 'INVALID_VALUE';
      const own = fighterProblem(sim, actor, mode);
      if (own !== null) return own;
      for (const id of [...allies, ...enemies]) {
        const other = near(sim, actor, id);
        if (other === null) return 'PARTNER_UNAVAILABLE';
        const problem = fighterProblem(sim, other, mode);
        if (problem !== null) return problem;
      }
      const costs = allies.map((id) => allyCost(sim, actor, sim.person(id), enemies, mode));
      if (costs.includes(null)) return 'ALLY_UNWILLING';
      if (actor.coins < costs.filter(Boolean).length * FEUD.price) return 'INSUFFICIENT_COINS';
      if (mode === 'sparring' && enemies.some((id) => sim.relation(id, actor.id).trust < -1000 || sim.person(id).vitality < 500)) return 'SPARRING_DECLINED';
      return null;
    },
    apply: (sim, { mode, objective, allies, enemies }, actor) => {
      // 目的是俘获时先制住倒下的人，章法里没写也一样。
      const own = sim.w.player.orders;
      const orders: Order[] = objective === 'capture' && mode === 'hostile'
        ? [{ when: 'always', action: 'restrain', threshold: 0, technique: null }, ...own.filter((item) => item.action !== 'finish')] : own;
      // 雇来的人动手前先收钱。
      for (const id of allies) {
        if (allyCost(sim, actor, sim.person(id), enemies, mode) !== true) continue;
        actor.coins -= FEUD.price;
        sim.person(id).coins += FEUD.price;
      }
      actor.energy -= BOUT.energy;
      // 对面打不过也会叫人，一边连本人至多三个。
      const foes = [...enemies];
      if (mode === 'hostile' && foes.length < 1 + FEUD.helpers) {
        const mine = [actor, ...allies.map((id) => sim.person(id))];
        const target = sim.person(enemies[0]);
        const party = gather(sim, target, mine, 1 + FEUD.helpers - foes.length);
        const free = party.helpers.filter((id) => id !== actor.id && !allies.includes(id) && !foes.includes(id));
        foes.push(...summon(sim, target, actor, free, party.hired));
      }
      resolveCombat(sim, { mode, objective, sides: [[actor.id, ...allies], foes], orders: { [actor.id]: orders } }, (person) => power(sim, person));
      const contract = contractOf(sim, actor.id);
      if (actor.died !== null || contract?.goal.kind !== 'capture') return;
      // 同伴替你制住的人，也算你捉到的。
      const target = sim.person(contract.goal.person);
      if (target.captive !== null && allies.includes(target.captive.by)) target.captive.by = actor.id;
      settleContract(sim, actor);
    },
  },
  rehearse: {
    check: (sim, { combo, partners }, actor) => {
      const def = comboDef(combo);
      if (def === undefined || !combosOf(sim).includes(def) || partners.length !== def.roles.length - 1) return 'INVALID_VALUE';
      const others = partners.map((id) => near(sim, actor, id));
      if (others.some((other) => other === null)) return 'PARTNER_UNAVAILABLE';
      return drillProblem(sim, def, [actor, ...(others as Person[])]);
    },
    apply: (sim, { combo, partners }, actor) => startDrill(sim, comboDef(combo)!, [actor, ...partners.map((id) => sim.person(id))]),
  },
  setOrders: {
    always: true,
    check: (_sim, { orders }) => {
      const last = orders.at(-1);
      return orders.length < 1 || orders.length > 8 || last?.action !== 'guard' || last.when !== 'always' || orders.some((item) => !range(item.threshold, 0, 1000)) ? 'INVALID_ORDERS' : null;
    },
    apply: (sim, { orders }) => void (sim.w.player.orders = orders.map((item) => ({ ...item }))),
  },
  escape: {
    always: true,
    check: (sim, _command, actor) => (actor.captive === null ? 'NOT_CAPTIVE' : actor.escapeTried === sim.w.month ? 'ALREADY_ACTED' : null),
    apply: (sim, _command, actor) => void tryEscape(sim, actor),
  },
  release: {
    check: (sim, { captive }, actor) => {
      const other = near(sim, actor, captive);
      if (other === null || other.captive === null) return 'NOT_CAPTIVE';
      return other.captive.by === actor.id || sim.canCommand(actor, actor.loc) ? null : 'NO_AUTHORITY';
    },
    apply: (sim, { captive }, actor) => {
      const other = sim.person(captive);
      releaseCaptive(sim, other, 'released');
      const wanted = letGo(sim, actor, other);
      sim.relate(other.id, actor.id, { trust: 1000, obligation: 1000, rivalry: -1000 });
      sim.shape(actor, { empathy: 100 });
      sim.fame(actor, wanted ?? 30);
    },
  },
  ransom: {
    check: (sim, { captive }, actor) => {
      const other = near(sim, actor, captive);
      if (other === null || other.captive === null) return 'NOT_CAPTIVE';
      // 赎别人时看守也得在场。
      if (other.captive.by !== actor.id && near(sim, actor, other.captive.by) === null) return 'CAPTOR_ABSENT';
      return ransomProblem(sim, actor, other);
    },
    apply: (sim, { captive }, actor) => ransom(sim, actor, sim.person(captive)),
  },
  persuade: {
    check: (sim, { captive }, actor) => {
      const other = near(sim, actor, captive);
      return other === null ? 'NOT_CAPTIVE' : persuadeProblem(sim, actor, other);
    },
    apply: (sim, { captive }, actor) => persuade(sim, actor, sim.person(captive)),
  },
  barter: {
    check: (sim, { captive, technique }, actor) => {
      const other = near(sim, actor, captive);
      return other === null ? 'NOT_CAPTIVE' : barterProblem(sim, actor, other, technique);
    },
    apply: (sim, { captive, technique }, actor) => barter(sim, actor, sim.person(captive), technique),
  },
  buyFreedom: { always: true, check: (sim, _command, actor) => buyFreedomProblem(sim, actor), apply: (sim, _command, actor) => buyFreedom(sim, actor) },
  surrender: { always: true, check: (sim, _command, actor) => yieldProblem(sim, actor), apply: (sim, _command, actor) => yieldTo(sim, actor) },
  treat: {
    check: (sim, { patient, target }, actor) => {
      const other = patient === actor.id ? actor : exists(sim, patient);
      return other === undefined ? 'PATIENT_UNAVAILABLE' : treatmentProblem(sim, actor, other, target);
    },
    apply: (sim, { patient, target }, actor) => void treat(sim, actor, sim.person(patient), target),
  },
  seekCare: {
    check: (sim, { healer, target }, actor) => {
      const other = exists(sim, healer);
      return other === undefined ? 'PATIENT_UNAVAILABLE' : careProblem(sim, actor, other, target);
    },
    apply: (sim, { healer, target }, actor) => void treat(sim, sim.person(healer), actor, target),
  },
  clinic: {
    check: (_sim, { price }, actor) => (rankOf(actor, 'healer') === 0 ? 'HEALER_REQUIRED' : CLINIC_PRICES.includes(price) ? null : 'INVALID_VALUE'),
    apply: (_sim, { price }, actor) => void (actor.clinic = price),
  },
  relayHealerLocation: {
    check: (sim, command, actor) => relayProblem(sim, actor, command),
    apply: (sim, command, actor) => {
      relayHealerLocation(sim, actor, command);
    },
  },
  graft: {
    check: (sim, { surgeon, donor }, actor) => {
      const other = exists(sim, surgeon);
      return other === undefined || sim.w.people[donor] === undefined ? 'PATIENT_UNAVAILABLE' : graftProblem(sim, actor, other, sim.person(donor));
    },
    apply: (sim, { surgeon, donor }, actor) => void graft(sim, actor, sim.person(surgeon), sim.person(donor)),
  },
  huntBeast: {
    check: (sim, { beast, allies, host }, actor) => {
      if (allies.length > TAILED.huntParty - 1 || new Set([actor.id, ...allies]).size !== 1 + allies.length) return 'INVALID_VALUE';
      const party = [actor];
      for (const id of allies) {
        const other = near(sim, actor, id);
        if (other === null || !present(other)) return 'PARTNER_UNAVAILABLE';
        const problem = fighterProblem(sim, other, 'hostile');
        if (problem !== null) return problem;
        if (allyProblem(sim, other, actor) !== null) return 'ALLY_UNWILLING';
        party.push(other);
      }
      return huntProblem(sim, actor, sim.w.beasts?.find((item) => item.id === beast), party, exists(sim, host));
    },
    apply: (sim, { beast, allies, host }, actor) => hunt(sim, actor, sim.w.beasts!.find((item) => item.id === beast)!, [actor, ...allies.map((id) => sim.person(id))], sim.person(host), (person) => power(sim, person)),
  },
  extractBeast: {
    check: (sim, { captive, host }, actor) => extractProblem(sim, actor, exists(sim, captive), sealerFor(sim, actor), exists(sim, host)),
    apply: (sim, { captive, host }, actor) => {
      actor.energy -= TAILED.huntEnergy;
      extract(sim, sim.person(captive), sim.person(host), actor);
    },
  },
  tameBeast: { check: (sim, _command, actor) => tameProblem(sim, actor), apply: (sim, _command, actor) => tame(sim, actor) },
  volunteerHost: { check: (sim, _command, actor) => volunteerProblem(sim, actor), apply: (sim, _command, actor) => volunteer(sim, actor) },
  answerSeal: {
    always: true,
    check: (sim, _command, actor) => (sim.w.sealing?.offer?.person !== actor.id ? 'NO_SEAL_OFFER' : actor.captive !== null ? 'CAPTIVE' : null),
    apply: (sim, { accept }) => answerSeal(sim, accept),
  },
  venom: {
    check: (_sim, { on }, actor) => (on && actor.skills.medicine < POISON.medicine ? 'VENOM_REQUIREMENTS' : null),
    apply: (_sim, { on }, actor) => {
      if (on) actor.venom = true;
      else delete actor.venom;
    },
  },
  studyArt: {
    check: (sim, { art, master }, actor) => {
      if (master === null) return !idle(actor) ? 'CHARACTER_BUSY' : medArtProblem(sim, actor, art, null);
      const other = near(sim, actor, master);
      if (other === null) return 'PARTNER_UNAVAILABLE';
      const problem = medArtProblem(sim, actor, art, other) ?? (interruptible(other) && idle(actor) ? null : 'CHARACTER_BUSY');
      return problem ?? (sim.trusted(other.id, actor) || actor.coins >= MEDICAL.bookFee ? null : 'INSUFFICIENT_COINS');
    },
    apply: (sim, { art, master }, actor) => {
      if (master === null) {
        actor.coins -= MEDICAL.bookFee;
        sim.mainSettlement(actor.loc)!.stock.coins += MEDICAL.bookFee;
        actor.activity = { kind: 'study', art, left: MEDICAL.bookMonths, total: MEDICAL.bookMonths };
        return;
      }
      const other = sim.person(master);
      if (!sim.trusted(other.id, actor)) {
        actor.coins -= MEDICAL.bookFee;
        other.coins += MEDICAL.bookFee;
      }
      apprentice(sim, other, actor, art);
    },
  },
  teachArt: {
    check: (sim, { student, art }, actor) => {
      const other = near(sim, actor, student);
      if (other === null) return 'PARTNER_UNAVAILABLE';
      return medArtProblem(sim, other, art, actor) ?? (idle(actor) && interruptible(other) ? null : 'CHARACTER_BUSY');
    },
    apply: (sim, { student, art }, actor) => apprentice(sim, actor, sim.person(student), art),
  },
  qualify: { check: (sim, { career }, actor) => qualifyProblem(sim, actor, career), apply: (sim, { career }, actor) => qualify(sim, actor, career) },
  seekOffice: {
    check: (sim, { settlement }, actor) => bidProblem(sim, actor, settlement),
    apply: (sim, { settlement }, actor) => bid(sim, actor, settlement),
  },
  seekKage: {
    check: (sim, { nation }, actor) => {
      const target = sim.w.nations.find((item) => item.id === nation);
      return target === undefined ? 'INVALID_VALUE' : challengeProblem(sim, actor, target);
    },
    apply: (sim, { nation }, actor) => challenge(sim, actor, nationById(sim, nation)),
  },
  borrow: {
    check: (sim, { account, lender, amount, pledge }, actor) => {
      if (account.kind === 'person' ? account.id !== String(actor.id) : headOf(sim, account)?.id !== actor.id) return 'NO_AUTHORITY';
      if (pledge !== undefined && !PLEDGES.includes(pledge)) return 'INVALID_VALUE';
      return loanProblem(sim, account, lender, amount, pledge);
    },
    apply: (sim, { account, lender, amount, pledge }) => borrow(sim, account, lender, amount, pledge),
  },
  repay: {
    check: (sim, { loan, amount }, actor) => {
      const item = loansOf(sim).find((entry) => entry.id === loan);
      if (item === undefined) return 'INVALID_VALUE';
      return headOf(sim, item.borrower)?.id === actor.id ? repayProblem(sim, loan, amount) : 'NO_AUTHORITY';
    },
    apply: (sim, { loan, amount }) => repay(sim, loan, amount),
  },
  lend: {
    check: (sim, { account, amount }, actor) => {
      if (account.kind !== 'person' && headOf(sim, account)?.id === actor.id) return 'NO_AUTHORITY';
      if (actor.coins < amount) return 'INSUFFICIENT_COINS';
      return loanProblem(sim, account, { kind: 'person', id: String(actor.id) }, amount);
    },
    apply: (sim, { account, amount }, actor) => borrow(sim, account, { kind: 'person', id: String(actor.id) }, amount),
  },
  setTax: {
    check: (sim, { rate }, actor) => {
      const nation = sim.w.nations.find((item) => item.ruler === actor.id);
      if (nation === undefined) return 'NOT_RULER';
      return TAX_RATES.includes(rate) && rate !== nation.tax ? null : 'INVALID_VALUE';
    },
    apply: (sim, { rate }, actor) => {
      const nation = sim.w.nations.find((item) => item.ruler === actor.id)!;
      nation.tax = rate;
      sim.emit('tax_set', [actor.id], { nation: nation.name, rate }, 2);
    },
  },
  schoolFound: {
    check: (sim, { settlement }, actor) => (office(sim, actor)?.settlement !== settlement ? 'NO_AUTHORITY' : schoolFoundProblem(sim, settlement)),
    apply: (sim, { settlement }, actor) => foundSchool(sim, settlement, actor),
  },
  schoolClose: {
    check: (sim, { settlement }, actor) => schoolChiefProblem(sim, actor, settlement),
    apply: (sim, { settlement }) => closeSchool(sim, schoolAt(sim, settlement)!),
  },
  schoolMajor: {
    check: (sim, { settlement, skill }, actor) => schoolChiefProblem(sim, actor, settlement) ?? (SCHOOL_SKILLS.includes(skill) ? null : 'INVALID_VALUE'),
    apply: (sim, { settlement, skill }) => void (schoolAt(sim, settlement)!.major = skill),
  },
  schoolHire: {
    check: (sim, { settlement, teacher }, actor) => {
      const other = exists(sim, teacher);
      return schoolChiefProblem(sim, actor, settlement) ?? (other === undefined || other.died !== null ? 'CHARACTER_UNAVAILABLE' : hireProblem(sim, settlement, other, actor));
    },
    apply: (sim, { settlement, teacher }) => hire(sim, schoolAt(sim, settlement)!, sim.person(teacher)),
  },
  schoolDismiss: {
    check: (sim, { settlement, teacher }, actor) => schoolChiefProblem(sim, actor, settlement) ?? (schoolAt(sim, settlement)!.teachers.includes(teacher) ? null : 'INVALID_VALUE'),
    apply: (sim, { settlement, teacher }) => release(sim, schoolAt(sim, settlement)!, teacher, 'dismissed'),
  },
  schoolApply: {
    check: (sim, { settlement }, actor) => hireProblem(sim, settlement, actor, chiefOf(sim, settlement)),
    apply: (sim, { settlement }, actor) => hire(sim, schoolAt(sim, settlement)!, actor),
  },
  schoolQuit: {
    check: (sim, _command, actor) => (schoolTaughtBy(sim, actor.id) === undefined ? 'INVALID_VALUE' : null),
    apply: (sim, _command, actor) => release(sim, schoolTaughtBy(sim, actor.id)!, actor.id, 'quit'),
  },
  brew: { check: (sim, { potion }, actor) => (!idle(actor) ? 'CHARACTER_BUSY' : brewProblem(sim, actor, potion)), apply: (sim, { potion }, actor) => brew(sim, actor, potion) },
  usePotion: {
    check: (sim, { potion, target }, actor) => {
      const other = target === actor.id ? actor : exists(sim, target);
      return other === undefined ? 'PARTNER_UNAVAILABLE' : useProblem(sim, actor, potion, other);
    },
    apply: (sim, { potion, target }, actor) => usePotion(sim, actor, potion, sim.person(target)),
  },
  sellPotion: { check: (sim, { potion }, actor) => sellPotionProblem(sim, actor, potion), apply: (sim, { potion }, actor) => sellPotion(sim, actor, potion) },
  hospitalFound: {
    check: (sim, { settlement }, actor) => (office(sim, actor)?.settlement !== settlement ? 'NO_AUTHORITY' : hospitalFoundProblem(sim, settlement)),
    apply: (sim, { settlement }, actor) => foundHospital(sim, settlement, actor),
  },
  hospitalOpen: { check: (sim, _command, actor) => clinicOpenProblem(sim, actor), apply: (sim, _command, actor) => openPrivate(sim, actor) },
  hospitalClose: {
    check: (sim, { settlement, owner }, actor) => hospitalChiefProblem(sim, actor, settlement, owner),
    apply: (sim, { settlement, owner }) => closeHospital(sim, hospitalOf(sim, settlement, owner)!),
  },
  hospitalHire: {
    check: (sim, { settlement, owner, doctor }, actor) => {
      const other = exists(sim, doctor);
      return hospitalChiefProblem(sim, actor, settlement, owner) ?? (other === undefined ? 'CHARACTER_UNAVAILABLE' : hireDoctorProblem(sim, hospitalOf(sim, settlement, owner), other, actor));
    },
    apply: (sim, { settlement, owner, doctor }) => hireDoctor(sim, hospitalOf(sim, settlement, owner)!, sim.person(doctor)),
  },
  hospitalDismiss: {
    check: (sim, { settlement, owner, doctor }, actor) => hospitalChiefProblem(sim, actor, settlement, owner) ?? (hospitalOf(sim, settlement, owner)!.staff.includes(doctor) ? null : 'INVALID_VALUE'),
    apply: (sim, { settlement, owner, doctor }) => releaseDoctor(sim, hospitalOf(sim, settlement, owner)!, doctor, 'dismissed'),
  },
  hospitalApply: {
    check: (sim, { settlement, owner }, actor) => hireDoctorProblem(sim, hospitalOf(sim, settlement, owner), actor, null),
    apply: (sim, { settlement, owner }, actor) => hireDoctor(sim, hospitalOf(sim, settlement, owner)!, actor),
  },
  hospitalQuit: {
    check: (sim, _command, actor) => (worksAt(sim, actor.id)?.staff.includes(actor.id) ? null : 'INVALID_VALUE'),
    apply: (sim, _command, actor) => releaseDoctor(sim, worksAt(sim, actor.id)!, actor.id, 'quit'),
  },
  hospitalFund: {
    check: (sim, { fund }, actor) => (ruledNation(sim, actor) === undefined ? 'NO_AUTHORITY' : SCHOOL_FUNDS.includes(fund) ? null : 'INVALID_VALUE'),
    apply: (sim, { fund }, actor) => {
      ruledNation(sim, actor)!.healthFund = fund;
      sim.emit('hospital_policy', [actor.id], { fund }, 2);
    },
  },
  squadMedic: {
    check: (sim, { medic }, actor) => {
      if (medic === null) return squadLedBy(sim, actor.id)?.medic === undefined ? 'NO_SQUAD' : null;
      const other = near(sim, actor, medic);
      return other === null ? 'PARTNER_UNAVAILABLE' : medicProblem(sim, actor, other);
    },
    apply: (sim, { medic }, actor) => {
      if (medic === null) delete squadLedBy(sim, actor.id)!.medic;
      else addMedic(sim, actor, sim.person(medic));
    },
  },
  schoolPolicy: {
    check: (sim, { policy }, actor) => (ruledNation(sim, actor) === undefined ? 'NO_AUTHORITY' : SCHOOL_FUNDS.includes(policy.fund) && typeof policy.war === 'boolean' ? null : 'INVALID_VALUE'),
    apply: (sim, { policy }, actor) => {
      ruledNation(sim, actor)!.schooling = { fund: policy.fund, war: policy.war };
      sim.emit('school_policy', [actor.id], { fund: policy.fund, war: policy.war }, 2);
    },
  },
  decreeCustom: {
    check: (sim, { kind, to }, actor) => decreeProblem(sim, actor, kind, to),
    apply: (sim, { kind, to }, actor) => decree(sim, actor, kind, to),
  },
  petitionCustom: {
    check: (sim, { nation, kind, to }, actor) => {
      const target = sim.w.nations.find((item) => item.id === nation);
      return target === undefined ? 'INVALID_VALUE' : petitionProblem(sim, actor, target, kind, to);
    },
    apply: (sim, { nation, kind, to }, actor) => petition(sim, actor, nationById(sim, nation), kind, to),
  },
  naturalize: {
    check: (sim, _command, actor) => naturalizeProblem(sim, actor),
    apply: (sim, _command, actor) => naturalize(sim, actor),
  },
  gangHunt: { check: (sim, { beast, keep }, actor) => gangHuntProblem(sim, actor, beast, keep), apply: (sim, { beast, keep }, actor) => gangHunt(sim, actor, beast, keep, (person) => power(sim, person)) },
  gangBuyBeast: { check: (sim, { accept }, actor) => buyBeastProblem(sim, actor, accept), apply: (sim, { accept }, actor) => buyBeast(sim, actor, accept) },
  gangJoin: { check: (sim, { gang }, actor) => joinGangProblem(sim, actor, gang), apply: (sim, { gang }, actor) => joinGang(sim, actor, gang) },
  gangLeave: { check: (sim, _command, actor) => leaveGangProblem(sim, actor), apply: (sim, _command, actor) => leaveGang(sim, actor) },
  gangFound: { check: (sim, _command, actor) => foundGangProblem(sim, actor), apply: (sim, _command, actor) => foundOwn(sim, actor) },
  gangRecruit: { check: (sim, { person }, actor) => gangRecruitProblem(sim, actor, person), apply: (sim, { person }, actor) => gangRecruit(sim, actor, person) },
  gangExpel: { check: (sim, { person }, actor) => expelProblem(sim, actor, person), apply: (sim, { person }, actor) => expel(sim, actor, person) },
  gangManage: { check: (sim, command, actor) => manageProblem(sim, actor, command), apply: (sim, { aim, split, base }, actor) => manage(sim, actor, { ...(aim === undefined ? {} : { aim }), ...(split === undefined ? {} : { split }), ...(base === undefined ? {} : { base }) }) },
  gangSend: { check: (sim, { job, target }, actor) => gangSendProblem(sim, actor, job, target), apply: (sim, { job, target }, actor) => sendCrew(sim, actor, job, target, (person) => power(sim, person)) },
  gangJob: { check: (sim, { slot }, actor) => jobProblem(sim, actor, slot), apply: (sim, { slot }, actor) => doJob(sim, actor, slot, (person) => power(sim, person)) },
  gangRefuse: { check: (sim, _command, actor) => refuseJobProblem(sim, actor), apply: (sim, _command, actor) => refuseJob(sim, actor) },
  gangAttack: { check: (sim, { gang }, actor) => attackProblem(sim, actor, gang), apply: (sim, { gang }, actor) => attack(sim, actor, gang, (person) => power(sim, person)) },
  gangReport: { check: (sim, { gang }, actor) => reportProblem(sim, actor, gang), apply: (sim, { gang }, actor) => report(sim, actor, gang, (person) => power(sim, person)) },
  gangSuppress: { check: (sim, { gang }, actor) => suppressProblem(sim, actor, gang), apply: (sim, { gang }, actor) => orderSuppress(sim, actor, gang, (person) => power(sim, person)) },
  gangTolerate: { check: (sim, { gang, on }, actor) => tolerateProblem(sim, actor, gang, on), apply: (sim, { gang, on }, actor) => tolerate(sim, actor, gang, on) },
  gangHire: { check: (sim, { gang, job, target }, actor) => gangHireProblem(sim, actor, gang, job, target), apply: (sim, { gang, job, target }, actor) => gangHire(sim, actor, gang, job, target) },
  blackSell: { check: (sim, { item }, actor) => fenceProblem(sim, actor, item), apply: (sim, { item }, actor) => fence(sim, actor, item) },
  blackBuy: { check: (sim, { good }, actor) => smuggleProblem(sim, actor, good), apply: (sim, { good }, actor) => smuggle(sim, actor, good) },
  blackScroll: { check: (sim, { art }, actor) => scrollBuyProblem(sim, actor, art), apply: (sim, { art }, actor) => buyScroll(sim, actor, art) },
  blackIntel: { check: (sim, { target }, actor) => intelProblem(sim, actor, target), apply: (sim, { target }, actor) => intel(sim, actor, target) },
  blackOrder: { check: (sim, { job, target }, actor) => orderProblem(sim, actor, job, target), apply: (sim, { job, target }, actor) => placeOrder(sim, actor, job, target) },
  kinRequest: { check: (sim, _command, actor) => requestProblem(sim, actor), apply: (sim, _command, actor) => request(sim, actor) },
  kinSteal: { check: (sim, _command, actor) => stealProblem(sim, actor), apply: (sim, _command, actor) => steal(sim, actor) },
  kinRead: { check: (sim, _command, actor) => readProblem(sim, actor), apply: (sim, _command, actor) => read(sim, actor) },
  kinStudy: { check: (sim, { art }, actor) => studyKinProblem(sim, actor, art), apply: (sim, { art }, actor) => studyKin(sim, actor, art) },
  kinMaster: { check: (sim, { art, master }, actor) => masterProblem(sim, actor, sim.w.people[master], art), apply: (sim, { art, master }, actor) => learnFrom(sim, actor, sim.person(master), art) },
  kinPractice: { check: (sim, { art }, actor) => practiceProblem(sim, actor, art), apply: (sim, { art }, actor) => practice(sim, actor, art) },
  kinDrain: { check: (sim, { victim }, actor) => drainProblem(sim, actor, victim), apply: (sim, { victim }, actor) => drain(sim, actor, victim) },
  kinRitual: { check: (sim, { own }, actor) => ritualProblem(sim, actor, own), apply: (sim, { own }, actor) => ritual(sim, actor, own) },
  kinWither: { check: (sim, _command, actor) => witherProblem(sim, actor), apply: (sim, _command, actor) => wither(sim, actor) },
  kinTransfer: { check: (sim, { victim }, actor) => transferProblem(sim, actor, victim), apply: (sim, { victim }, actor) => transferLife(sim, actor, victim) },
  kinSubstitute: { check: (sim, { victim }, actor) => substituteProblem(sim, actor, victim), apply: (sim, { victim }, actor) => substitute(sim, actor, victim) },
  kinRaise: { check: (sim, { body }, actor) => raiseProblem(sim, actor, body), apply: (sim, { body }, actor) => raise(sim, actor, body) },
  kinSummon: { check: (sim, { body, boon, victim }, actor) => (KIN_BOONS.includes(boon) ? summonProblem(sim, actor, body, boon, victim) : 'INVALID_VALUE'), apply: (sim, { body, boon, victim }, actor) => summonDead(sim, actor, body, boon, victim) },
  summonApprentice: { check: (sim, { master }, actor) => signProblem(sim, actor, sim.w.people[master]), apply: (sim, { master }, actor) => signOn(sim, actor, sim.person(master)) },
  summonSeek: { check: (sim, { family }, actor) => seekProblem(sim, actor, family), apply: (sim, { family }, actor) => seek(sim, actor, family) },
  clanSecretAsk: { check: (sim, { clan }, actor) => askProblem(sim, actor, clan), apply: (sim, { clan }, actor) => ask(sim, actor, clan) },
  clanScrollSteal: { check: (sim, { clan }, actor) => scrollStealProblem(sim, actor, clan), apply: (sim, { clan }, actor) => stealScroll(sim, actor, clan) },
  wayApprentice: { check: (sim, { master }, actor) => wayEnterProblem(sim, actor, sim.w.people[master]), apply: (sim, { master }, actor) => wayEnter(sim, actor, sim.person(master)) },
  wayPractice: { check: (sim, _command, actor) => practiceWayProblem(sim, actor), apply: (sim, _command, actor) => practiceWay(sim, actor) },
  puppetBuild: { check: (sim, _command, actor) => puppetBuildProblem(sim, actor), apply: (sim, _command, actor) => puppetBuild(sim, actor) },
  puppetRepair: { check: (sim, _command, actor) => puppetRepairProblem(sim, actor), apply: (sim, _command, actor) => puppetRepair(sim, actor) },
  wardRaise: { check: (sim, _command, actor) => wardProblem(sim, actor), apply: (sim, _command, actor) => ward(sim, actor) },
  kinSeal: { check: (sim, { target }, actor) => sealKinProblem(sim, actor, sim.w.people[target]), apply: (sim, { target }, actor) => sealKin(sim, actor, sim.person(target)) },
  rogueTrack: { check: (sim, { target }, actor) => trackProblem(sim, actor, sim.w.people[target]), apply: (sim, { target }, actor) => track(sim, actor, sim.person(target)) },
  bladeApply: { check: (sim, _command, actor) => applyBladeProblem(sim, actor), apply: (sim, _command, actor) => applyBlade(sim, actor, (person) => power(sim, person)) },
  bladeReturn: { check: (sim, _command, actor) => returnBladeProblem(sim, actor), apply: (sim, _command, actor) => returnBlade(sim, actor) },
  bladeSeek: { check: (sim, _command, actor) => seekBladeProblem(sim, actor), apply: (sim, _command, actor) => seekBlade(sim, actor) },
  bladeRebuild: { check: (sim, _command, actor) => rebuildProblem(sim, actor), apply: (sim, _command, actor) => rebuild(sim, actor) },
  summonTend: { check: (sim, _command, actor) => tendProblem(sim, actor), apply: (sim, _command, actor) => tend(sim, actor) },
  sageTrain: {
    check: (sim, _command, actor) => (!interruptible(actor) ? 'CHARACTER_BUSY' : sageProblem(sim, actor)),
    apply: (sim, _command, actor) => {
      abandonActivity(sim, actor);
      actor.activity = { kind: 'sage', left: SAGE.months, total: SAGE.months };
      sim.emit('sage_started', [actor.id], {}, 2);
    },
  },
  kinArm: { check: (_sim, { art }, actor) => (knowsKin(actor, art) ? null : 'KIN_UNKNOWN'), apply: (_sim, { art, on }, actor) => setArmed(actor, art, on) },
  kinBan: { check: (sim, { art, allow }, actor) => banProblem(sim, actor, art, allow), apply: (sim, { art, allow }, actor) => setBan(sim, sim.w.nations.find((item) => item.id === actor.nation)!, art, allow) },
  rootFound: { check: (sim, _command, actor) => rootFoundProblem(sim, actor), apply: (sim, { aim }, actor) => foundRoot(sim, actor, aim) },
  rootAnswer: { check: (sim, _command, actor) => (offerFor(sim, actor) === undefined ? 'ROOT_NO_OFFER' : null), apply: (sim, { reply }, actor) => answerRoot(sim, actor, reply) },
  rootRecruit: { check: (sim, { person }, actor) => (sim.w.people[person] === undefined ? 'PARTNER_UNAVAILABLE' : rootRecruitProblem(sim, actor, sim.person(person))), apply: (sim, { person }, actor) => rootRecruit(sim, actor, sim.person(person)) },
  rootAssassinate: { check: (sim, { target }, actor) => rootKillProblem(sim, actor, target), apply: (sim, { target }, actor) => rootKill(sim, actor, target, (person) => power(sim, person)) },
  rootCoup: { check: (sim, _command, actor) => coupProblem(sim, actor), apply: (sim, _command, actor) => coup(sim, actor, (person) => power(sim, person)) },
  rootInform: { check: (sim, _command, actor) => informProblem(sim, actor), apply: (sim, _command, actor) => informOn(sim, actor) },
  rootQuit: { check: (sim, _command, actor) => rootQuitProblem(sim, actor), apply: (sim, _command, actor) => quitRoot(sim, actor) },
  rootProbe: { check: (sim, { person }, actor) => (sim.w.people[person] === undefined ? 'PARTNER_UNAVAILABLE' : probeProblem(sim, actor, person)), apply: (sim, { person }, actor) => probe(sim, actor, person) },
  spyStart: { check: (sim, { settlement, aim }, actor) => (SPY_AIMS_IDS.includes(aim) ? spy.startOpProblem(sim, actor, settlement, aim) : 'SPY_NO_OP'), apply: (sim, { settlement, aim }, actor) => spy.startOp(sim, actor, settlement, aim) },
  spyStep: { check: (sim, { approach }, actor) => (SPY_APPROACHES.includes(approach) ? spy.stepProblem(sim, actor, approach) : 'SPY_NO_OP'), apply: (sim, { approach }, actor) => spy.step(sim, actor, approach) },
  spyBlown: { check: (sim, { how }, actor) => spy.blownProblem(sim, actor, how), apply: (sim, { how }, actor) => spy.blown(sim, actor, how, (person) => power(sim, person)) },
  spyAbort: { check: (sim, _command, actor) => spy.abortProblem(sim, actor), apply: (sim, _command, actor) => spy.abort(sim, actor) },
  spySweep: { check: (sim, _command, actor) => spy.sweepProblem(sim, actor), apply: (sim, _command, actor) => spy.sweep(sim, actor) },
  spySuspect: { check: (sim, { target, how }, actor) => spy.suspectProblem(sim, actor, target, how), apply: (sim, { target, how }, actor) => spy.dealSuspect(sim, actor, target, how, (person) => power(sim, person)) },
  spyVerdict: { check: (sim, { target, how }, actor) => spy.verdictProblem(sim, actor, target, how), apply: (sim, { target, how }) => spy.verdict(sim, target, how) },
  turnAnswer: { check: (sim, _command, actor) => spy.turnProblem(sim, actor), apply: (sim, { accept }, actor) => spy.answerTurn(sim, actor, accept) },
  turnPass: { check: (sim, _command, actor) => spy.passProblem(sim, actor), apply: (sim, _command, actor) => spy.pass(sim, actor) },
  turnLeave: { check: (sim, _command, actor) => spy.leaveProblem(sim, actor), apply: (sim, { confess }, actor) => spy.leaveTurned(sim, actor, confess) },
  anbuApply: { check: (sim, _command, actor) => applyProblem(sim, actor), apply: (sim, _command, actor) => applyAnbu(sim, actor, (person) => power(sim, person)) },
  anbuAnswer: { check: (sim, _command, actor) => (offerOf(sim, actor) === undefined ? 'ANBU_NO_MISSION' : null), apply: (sim, { accept }, actor) => answerInvite(sim, actor, accept) },
  anbuExecute: { check: (sim, { slot }, actor) => executeProblem(sim, actor, slot), apply: (sim, { slot }, actor) => executeMission(sim, actor, slot, (person) => power(sim, person)) },
  anbuRefuse: { check: (sim, _command, actor) => refuseProblem(sim, actor), apply: (sim, _command, actor) => refuse(sim, actor) },
  anbuQuit: { check: (sim, _command, actor) => quitProblem(sim, actor), apply: (sim, _command, actor) => quit(sim, actor) },
  anbuRecruit: { check: (sim, { person }, actor) => (sim.w.people[person] === undefined ? 'PARTNER_UNAVAILABLE' : recruitProblem(sim, actor, sim.person(person))), apply: (sim, { person }, actor) => recruit(sim, actor, sim.person(person)) },
  anbuDismiss: { check: (sim, { person }, actor) => ownMemberProblem(sim, actor, person), apply: (sim, { person }) => dismiss(sim, person) },
  anbuCaptain: { check: (sim, { person }, actor) => ownMemberProblem(sim, actor, person), apply: (sim, { person }, actor) => appoint(sim, actor, person) },
  anbuDirect: { check: (sim, _command, actor) => (ruledBy(sim, actor.id) === undefined ? 'ANBU_NOT_KAGE' : null), apply: (sim, { on }) => setDirect(sim, on) },
  anbuSend: { check: (sim, { person, kind, target }, actor) => sendProblem(sim, actor, person, kind, target), apply: (sim, { person, kind, target }) => send(sim, person, kind, target, (other) => power(sim, other)) },
  defect: { check: (sim, _command, actor) => defectProblem(sim, actor), apply: (sim, _command, actor) => defect(sim, actor) },
  shadowWork: { check: (sim, _command, actor) => shadowProblem(sim, actor), apply: (sim, _command, actor) => shadowWork(sim, actor) },
  lieLow: {
    check: (sim, _command, actor) => (atLarge(sim, actor.id) ? null : 'NOT_ROGUE'),
    apply: (sim, { on }, actor) => lieLow(sim, actor, on),
  },
  seekRefuge: { check: (sim, _command, actor) => refugeProblem(sim, actor), apply: (sim, _command, actor) => seekRefuge(sim, actor) },
  atone: { check: (sim, _command, actor) => atoneProblem(sim, actor), apply: (sim, _command, actor) => atone(sim, actor) },
  joinBand: {
    check: (sim, { other }, actor) => (sim.w.people[other] === undefined ? 'INVALID_VALUE' : bandProblem(sim, actor, sim.person(other))),
    apply: (sim, { other }, actor) => joinBand(sim, actor, sim.person(other)),
  },
  leaveBand: {
    check: (sim, _command, actor) => (bandOf(sim, actor.id).length > 0 ? null : 'NOT_ROGUE'),
    apply: (sim, _command, actor) => leaveBand(sim, actor),
  },
  handOver: {
    check: (sim, { captive }, actor) => {
      const other = near(sim, actor, captive);
      return other === null ? 'NOT_CAPTIVE' : handOverProblem(sim, actor, other);
    },
    apply: (sim, { captive }, actor) => handOver(sim, actor, sim.person(captive)),
  },
  declareIndependence: {
    check: (sim, { settlement }, actor) => independenceProblem(sim, actor, settlement),
    apply: (sim, { settlement }, actor) => declareIndependence(sim, actor, settlement),
  },
  foundVillage: {
    check: (sim, { parent, province, governor }, actor) => {
      if (!sim.can(actor, 'spend', parent)) return 'NO_AUTHORITY';
      const own = sim.settlement(parent);
      if (actor.loc !== own.province && actor.loc !== province) return 'NOT_HERE';
      return villageProblem(sim, own, province, exists(sim, governor) ?? null, villageFunding(sim, own, actor) !== null);
    },
    apply: (sim, { parent, province, governor }, actor) => {
      payShortfall(sim, sim.settlement(parent), actor);
      foundVillage(sim, sim.settlement(parent), province, sim.person(governor));
    },
  },
  foundInstitution: {
    check: (sim, { settlement, blueprint }, actor) => (sim.can(actor, 'spend', settlement) ? institutionProblem(sim, sim.settlement(settlement), blueprint, actor) : 'NO_AUTHORITY'),
    apply: (sim, { settlement, blueprint }, actor) => void foundInstitution(sim, sim.settlement(settlement), blueprint, actor),
  },
  research: {
    check: (sim, { institution, knowledge }, actor) => {
      const target = sim.w.institutions.find((item) => item.id === institution);
      return target === undefined ? 'INSTITUTION_GONE' : researchProblem(sim, actor, target, knowledge);
    },
    apply: (sim, { institution, knowledge }, actor) => startResearch(sim, actor, sim.w.institutions.find((item) => item.id === institution)!, knowledge),
  },
  declareWar: {
    check: (sim, { target }, actor) => {
      const own = ruledNation(sim, actor);
      const other = sim.w.nations.find((item) => item.id === target);
      return own === undefined ? 'NOT_RULER' : other === undefined ? 'WAR_TARGET_INVALID' : warProblem(sim, own, other);
    },
    apply: (sim, { target }, actor) => declareWar(sim, ruledNation(sim, actor)!, nationById(sim, target)),
  },
  proposePeace: {
    check: (sim, _command, actor) => {
      const own = ruledNation(sim, actor);
      if (own === undefined) return 'NOT_RULER';
      const war = sim.w.wars.find((item) => item.aggressor === own.id || item.defender === own.id);
      if (war === undefined) return 'NO_WAR';
      return acceptsPeace(sim, war, war.aggressor === own.id ? 'D' : 'A', false) ? null : 'PEACE_REFUSED';
    },
    apply: (sim, _command, actor) => {
      const own = ruledNation(sim, actor)!;
      endWar(sim, sim.w.wars.find((item) => item.aggressor === own.id || item.defender === own.id)!, 'white_peace');
    },
  },
  peaceTerms: {
    check: (sim, { terms }, actor) => {
      const own = ruledNation(sim, actor);
      if (own === undefined) return 'NOT_RULER';
      const war = warOf(sim, own.id);
      if (war === undefined) return 'NO_WAR';
      const problem = termsProblem(sim, war, terms);
      return problem ?? (accepts(sim, war, foeOf(sim, war, own.id), terms) ? null : 'PEACE_TERMS_REFUSED');
    },
    apply: (sim, { terms }, actor) => makePeace(sim, warOf(sim, ruledNation(sim, actor)!.id)!, terms),
  },
  answerPeace: {
    check: (sim, _command, actor) => (liveOffer(sim)?.own.ruler === actor.id ? null : 'PEACE_NO_OFFER'),
    apply: (sim, { accept }) => answerPeaceOffer(sim, accept),
  },
  peaceMission: {
    check: (sim, { choice }, actor) => {
      if (liveMission(sim)?.person.id !== actor.id) return 'PEACE_NO_MISSION';
      if (choice === 'decline') return null;
      if (choice !== 'go') return 'INVALID_VALUE';
      return actor.energy < PEACE.energy ? 'INSUFFICIENT_ENERGY' : null;
    },
    apply: (sim, { choice }) => answerMission(sim, choice),
  },
  tearTreaty: {
    check: (sim, { target }, actor) => {
      const own = ruledNation(sim, actor);
      if (own === undefined) return 'NOT_RULER';
      return tearProblem(sim, own, target);
    },
    apply: (sim, { target }, actor) => tearTreaty(sim, ruledNation(sim, actor)!, nationById(sim, target)),
  },
  proposeAlliance: {
    check: (sim, { target }, actor) => {
      const own = ruledNation(sim, actor);
      const other = sim.w.nations.find((item) => item.id === target);
      return own === undefined ? 'NOT_RULER' : other === undefined ? 'ALLIANCE_TARGET_INVALID' : allianceProblem(sim, own, other);
    },
    apply: (sim, { target }, actor) => formAlliance(sim, ruledNation(sim, actor)!, nationById(sim, target)),
  },
  breakAlliance: {
    check: (sim, _command, actor) => {
      const own = ruledNation(sim, actor);
      return own === undefined ? 'NOT_RULER' : allyOf(sim, own.id) === undefined ? 'NO_ALLIANCE' : null;
    },
    apply: (sim, _command, actor) => breakAlliance(sim, ruledNation(sim, actor)!),
  },
  proposeVassal: {
    check: (sim, { target }, actor) => {
      const own = ruledNation(sim, actor);
      const other = sim.w.nations.find((item) => item.id === target);
      if (own === undefined) return 'NOT_RULER';
      if (other === undefined) return 'VASSAL_TARGET_INVALID';
      return vassalProblem(sim, own, other) ?? (yields(sim, own, other) ? null : 'VASSAL_REFUSED');
    },
    apply: (sim, { target }, actor) => submit(sim, ruledNation(sim, actor)!, nationById(sim, target)),
  },
  seekProtector: {
    check: (sim, { target }, actor) => {
      const own = ruledNation(sim, actor);
      const other = sim.w.nations.find((item) => item.id === target);
      return own === undefined ? 'NOT_RULER' : other === undefined ? 'VASSAL_TARGET_INVALID' : vassalProblem(sim, other, own);
    },
    apply: (sim, { target }, actor) => submit(sim, nationById(sim, target), ruledNation(sim, actor)!),
  },
  annexVassal: {
    check: (sim, { target }, actor) => {
      const own = ruledNation(sim, actor);
      const other = sim.w.nations.find((item) => item.id === target);
      return own === undefined ? 'NOT_RULER' : other === undefined ? 'VASSAL_NOT_YOURS' : annexProblem(sim, own, other);
    },
    apply: (sim, { target }, actor) => annex(sim, ruledNation(sim, actor)!, nationById(sim, target)),
  },
  releaseVassal: {
    check: (sim, { target }, actor) => {
      const own = ruledNation(sim, actor);
      if (own === undefined) return 'NOT_RULER';
      return sim.w.nations.find((item) => item.id === target)?.overlord === own.id ? null : 'VASSAL_NOT_YOURS';
    },
    apply: (sim, { target }) => freeVassal(sim, nationById(sim, target), 'released'),
  },
  breakVassal: {
    check: (sim, _command, actor) => {
      const own = ruledNation(sim, actor);
      if (own === undefined) return 'NOT_RULER';
      return own.overlord === undefined ? 'VASSAL_NONE' : warOf(sim, own.id) === undefined ? null : 'NATION_AT_WAR';
    },
    apply: (sim, _command, actor) => leaveLord(sim, ruledNation(sim, actor)!),
  },
  explore: {
    check: (sim, { ruin }, actor) => exploreProblem(sim, actor, sim.w.ruins.find((item) => item.id === ruin)!) ?? (sim.age(actor) < ADULT ? 'TOO_YOUNG' : null),
    apply: (sim, { ruin, bold }, actor) => explore(sim, actor, sim.w.ruins.find((item) => item.id === ruin)!, bold),
  },
  confront: {
    check: (sim, { creature }, actor) => confrontProblem(sim, actor, sim.w.creatures.find((item) => item.id === creature)!),
    apply: (sim, { creature, slay }, actor) => confront(sim, actor, sim.w.creatures.find((item) => item.id === creature)!, slay),
  },
  offerPact: {
    check: (sim, { kind, patron, settlement }, actor) => (sim.minor(actor) ? 'TOO_YOUNG' : pactProblem(sim, actor, kind, patron, settlement)),
    apply: (sim, { kind, patron, settlement }, actor) => makePact(sim, actor, kind, patron, settlement),
  },
  breakPact: {
    check: (sim, _command, actor) => (sim.w.pacts.some((item) => item.partner === actor.id) ? null : 'NO_PACT'),
    apply: (sim, _command, actor) => endPact(sim, sim.w.pacts.find((item) => item.partner === actor.id)!, 'broken'),
  },
  setRenew: {
    always: true,
    check: (sim, _command, actor) => (sim.w.pacts.some((item) => item.partner === actor.id && item.kind === 'beast_bond' && item.own === true) ? null : 'NO_PACT'),
    apply: (sim, { renew }, actor) => {
      const pact = sim.w.pacts.find((item) => item.partner === actor.id)!;
      if (renew) delete pact.lapses;
      else pact.lapses = true;
    },
  },
  startProject: { check: (sim, { project, name }, actor) => startProblem(sim, actor, project, name), apply: (sim, { project, name }, actor) => startProject(sim, actor, project, name) },
  abandonProject: { check: (sim, { project }, actor) => abandonProblem(sim, actor, project), apply: (sim, { project }, actor) => abandonProject(sim, actor, project) },
  answerProject: { check: (sim, { project }, actor) => answerProblem(sim, actor, project), apply: (sim, { project, bold }, actor) => answerProject(sim, actor, project, bold) },
  study: {
    check: (sim, { knowledge }, actor) => (sim.minor(actor) ? 'TOO_YOUNG' : studyProblem(sim, actor, knowledge)),
    apply: (sim, { knowledge }, actor) => beginStudy(sim, actor, knowledge),
  },
  dropStudy: {
    check: (sim, _command, actor) => (sim.w.study?.person === actor.id ? null : 'NO_STUDY'),
    apply: (sim) => void delete sim.w.study,
  },
  offering: {
    check: (sim, { patron }, actor) => (sim.minor(actor) ? 'TOO_YOUNG' : offeringProblem(sim, actor, patron)),
    apply: (sim, { patron }, actor) => offer(sim, actor, patron),
  },
  studyScroll: {
    check: (sim, _command, actor) => (sim.minor(actor) ? 'TOO_YOUNG' : scrollProblem(sim, actor)),
    apply: (sim, _command, actor) => studyScroll(sim, actor),
  },
  giveArtifact: {
    check: (sim, { artifact, to }, actor) => {
      if (!heldBy(sim, actor.id).some((item) => item.id === artifact)) return 'ARTIFACT_NOT_HELD';
      if (near(sim, actor, to) === null) return 'CHARACTER_UNAVAILABLE';
      return heldBy(sim, to).length >= 3 ? 'ARTIFACT_HOLDER_CAP' : null;
    },
    apply: (sim, { artifact, to }, actor) => {
      const item = sim.w.artifacts.find((entry) => entry.id === artifact)!;
      const from = item.holder;
      item.holder = { kind: 'person', id: to };
      item.provenance.push({ month: sim.w.month, kind: 'gifted', from, to: item.holder });
      sim.relate(to, actor.id, { trust: 1000, obligation: 1500, affection: 500 });
      sim.emit('artifact_moved', [actor.id, to], { artifact, reason: 'gifted' }, 3);
    },
  },
  enterRealm: {
    check: (sim, { realm }, actor) => enterProblem(sim, actor, sim.w.realms.find((item) => item.id === realm)!) ?? (sim.age(actor) < ADULT ? 'TOO_YOUNG' : null),
    apply: (sim, { realm }, actor) => {
      enterRealm(sim, actor, sim.w.realms.find((item) => item.id === realm)!);
      escort(sim, actor);
    },
  },
  leaveRealm: {
    always: true,
    check: (sim, _command, actor) => {
      const realm = sim.w.realms.find((item) => item.visitor === actor.id);
      return realm === undefined ? 'NOT_IN_REALM' : realm.trap > 0 ? 'REALM_TRAPPED' : null;
    },
    apply: (sim, _command, actor) => closeRealm(sim, sim.w.realms.find((item) => item.visitor === actor.id)!, 'left'),
  },
  ruleChoice: {
    always: true,
    check: (sim, { choice, option }, actor) => {
      const pending = sim.w.pending.find((item) => item.id === choice && item.person === actor.id);
      if (pending === undefined) return 'CHOICE_GONE';
      const found = sim.c.modRules.find((item) => item.id === pending.rule)?.choices?.find((item) => item.id === option);
      return found === undefined ? 'CHOICE_GONE' : effectsProblem(sim, found.effects, actor);
    },
    apply: (sim, { choice, option }) => resolveChoice(sim, choice, option),
  },
  lifeChoice: {
    always: true,
    check: (sim, { choice, option }, actor) => {
      const road = sim.w.crossroads.find((item) => item.id === choice && item.person === actor.id);
      const found = road === undefined || moot(sim, road) ? undefined : lifeOption(sim.c, road.event, option);
      return found === undefined ? 'CHOICE_GONE' : lifeProblem(sim, found, actor, road!.other === null ? null : sim.person(road!.other));
    },
    apply: (sim, { choice, option }) => {
      const road = sim.w.crossroads.find((item) => item.id === choice)!;
      settle(sim, road, lifeOption(sim.c, road.event, option)!);
    },
  },
  storyChoice: {
    always: true,
    check: (sim, { step, option }) => {
      const { story } = sim.w;
      const now = story === null || story.step !== step ? undefined : storyStep(sim.c, story);
      const found = now?.kind === 'choice' ? now.options.find((item) => item.id === option) : undefined;
      return found === undefined ? 'STORY_GONE' : storyProblem(sim, story!, found.effects);
    },
    apply: (sim, { option }) => follow(sim, option),
  },
  storyAttempt: {
    check: (sim, { step }) => (sim.w.story === null || sim.w.story.step !== step || storyStep(sim.c, sim.w.story)?.kind !== 'test' ? 'STORY_GONE' : null),
    apply: (sim) => attemptTest(sim),
  },
  storyDrop: { always: true, check: (sim) => (sim.w.story === null ? 'STORY_GONE' : null), apply: (sim) => lapse(sim, 'dropped') },
  retire: {
    check: (sim, { successor }, actor) => {
      if (!isElder(sim, actor)) return 'RETIREMENT_NOT_ELIGIBLE';
      if (sim.w.player.retired !== null && sim.w.month - sim.w.player.retired < 60) return 'RETIREMENT_COOLDOWN';
      if (!interruptible(actor)) return 'CHARACTER_BUSY';
      if (successor === null) return null;
      const heir = heirsOf(sim, actor.id).find((person) => person.id === successor);
      return heir === undefined || sim.age(heir) < 144 ? 'SUCCESSOR_NOT_ELIGIBLE' : null;
    },
    apply: (sim, { successor }, actor) => {
      sim.w.player.retired = sim.w.month;
      actor.willing = true;
      sim.emit('retired', [actor.id], {}, 3);
      takeControl(sim, successor === null ? null : sim.person(successor), 'retire');
    },
  },
  setHeir: {
    always: true,
    check: (sim, { heir }, actor) => {
      if (!isElder(sim, actor)) return 'NOT_ELDERLY';
      return heir === null || heirsOf(sim, actor.id).some((person) => person.id === heir) ? null : 'HEIR_UNLISTED';
    },
    apply: (sim, { heir }) => void (sim.w.player.heir = heir),
  },
  setWill: {
    always: true,
    check: (sim, { wish }, actor) => (!isElder(sim, actor) ? 'NOT_ELDERLY' : wish === null ? null : wishProblem(sim, actor, wish)),
    apply: (sim, { wish }) => void (sim.w.player.will = wish === null ? null : { ...wish }),
  },
  foundBranch: {
    check: (sim, _command, actor) => foundProblem(sim, actor),
    apply: (sim, _command, actor) => {
      // 安家的钱付给本地。
      actor.coins -= BRANCH.cost;
      sim.mainSettlement(actor.loc)!.stock.coins += BRANCH.cost;
      found(sim, actor);
    },
  },
  inviteBranch: {
    check: (sim, { target }, actor) => inviteProblem(sim, actor, sim.w.people[target]),
    apply: (sim, { target }, actor) => join(sim, branchOf(sim, actor)!, sim.person(target)),
  },
  dissolveBranch: {
    always: true,
    check: (sim, _command, actor) => (branchOf(sim, actor)?.head === actor.id ? null : 'BRANCH_NOT_HEAD'),
    apply: (sim, _command, actor) => merge(sim, branchOf(sim, actor)!, 'dissolved'),
  },
  claimClan: {
    always: true,
    check: (sim, { accept }, actor) => {
      const branch = branchOf(sim, actor);
      if (branch === undefined || branch.head !== actor.id || branch.claim === null) return 'BRANCH_NO_CLAIM';
      return accept && actor.captive !== null ? 'CAPTIVE' : null;
    },
    apply: (sim, { accept }, actor) => {
      const branch = branchOf(sim, actor)!;
      if (accept) takeOver(sim, branch);
      else branch.claim = null;
    },
  },
  council: {
    always: true,
    check: (sim, { choice }, actor) => {
      const { motion } = sim.w.council;
      if (motion === null || motion.player !== actor.id || motionMoot(sim, motion)) return 'BRANCH_NO_MOTION';
      if (!choices(sim, motion).includes(choice)) return 'INVALID_VALUE';
      if (actor.captive !== null) return 'CAPTIVE';
      if (choice === 'follow' && actor.branch !== null) return 'BRANCH_ALREADY';
      return choice === 'vouch' && actor.coins < COUNCIL.vouch ? 'INSUFFICIENT_COINS' : null;
    },
    apply: (sim, { choice }) => answer(sim, choice),
  },
  joinClanGuest: {
    check: (sim, { clan }, actor) => guestProblem(sim, actor, clan),
    apply: (sim, { clan }, actor) => joinAsGuest(sim, actor, clan),
  },
  leaveClanGuest: {
    always: true,
    check: (sim, _command, actor) => (guestOf(sim, actor.id) === undefined ? 'CLAN_NOT_GUEST' : null),
    apply: (sim, _command, actor) => leaveGuest(sim, actor),
  },
  challengeElder: {
    check: (sim, { target }, actor) => clanChallengeProblem(sim, actor, sim.w.people[target]),
    apply: (sim, { target }, actor) => challengeElder(sim, actor, sim.person(target)),
  },
  backElder: {
    always: true,
    check: (sim, { target }, actor) => {
      if (clanRank(sim, actor) !== 'elder') return 'CLAN_NOT_ELDER_SELF';
      const other = sim.w.people[target];
      return other === undefined || other.died !== null || clanRank(sim, other) === 'leader' || clanRank(sim, other) === 'elder' || houseOf(sim, other) !== houseOf(sim, actor) ? 'INVALID_VALUE' : null;
    },
    apply: (sim, { target }, actor) => void (clanState(sim, houseOf(sim, actor)!)!.backed = target),
  },
  forceLeader: {
    check: (sim, _command, actor) => forceProblem(sim, actor),
    apply: (sim, _command, actor) => forceLeader(sim, actor),
  },
  standLeader: {
    always: true,
    check: (sim, _command, actor) => {
      const state = actor.clan === null ? undefined : clanState(sim, actor.clan);
      if (state?.contest === undefined) return 'CLAN_NO_CONTEST';
      return !contender(sim, actor, state.id) ? 'CLAN_NOT_CONTENDER' : state.contest.stand === true ? 'CLAN_STOOD' : null;
    },
    apply: (sim, _command, actor) => void (clanState(sim, actor.clan!)!.contest!.stand = true),
  },
  voteLeader: {
    always: true,
    check: (sim, { target }, actor) => {
      const state = actor.clan === null ? undefined : clanState(sim, actor.clan);
      if (state?.contest === undefined) return 'CLAN_NO_CONTEST';
      if (clanRank(sim, actor) !== 'elder') return 'CLAN_NOT_ELDER_SELF';
      return candidates(sim, state).some((person) => person.id === target) ? null : 'INVALID_VALUE';
    },
    apply: (sim, { target }, actor) => void (clanState(sim, actor.clan!)!.contest!.vote = target),
  },
  askClanArt: {
    check: (sim, _command, actor) => artProblem(sim, actor),
    apply: (sim, _command, actor) => teachArt(sim, actor),
  },
  foundClan: {
    check: (sim, { technique }, actor) => houseProblem(sim, actor, technique),
    apply: (sim, { technique }, actor) => void foundHouse(sim, actor, technique),
  },
  clanAlly: {
    always: true,
    check: (sim, { clan }, actor) => {
      if (clanRank(sim, actor) !== 'leader') return 'CLAN_NOT_LEADER';
      return clanAllyProblem(sim, actor.clan!, clan);
    },
    apply: (sim, { clan }, actor) => formPact(sim, actor.clan!, clan),
  },
  clanAllyEnd: {
    always: true,
    check: (sim, _command, actor) => (clanRank(sim, actor) !== 'leader' ? 'CLAN_NOT_LEADER' : allyClan(sim, actor.clan!) === undefined ? 'CLAN_NO_ALLY' : null),
    apply: (sim, _command, actor) => endClanPact(sim, actor.clan!),
  },
  clanWar: {
    check: (sim, { clan }, actor) => (clanRank(sim, actor) !== 'leader' ? 'CLAN_NOT_LEADER' : clanWarProblem(sim, actor.clan!, clan)),
    apply: (sim, { clan }, actor) => declareClanWar(sim, actor.clan!, clan),
  },
  clanPeace: {
    always: true,
    check: (sim, _command, actor) => peaceProblem(sim, actor),
    apply: (sim, _command, actor) => suePeace(sim, actor.clan!),
  },
  clanFight: {
    always: true,
    check: (sim, _command, actor) => {
      const war = actor.clan === null ? undefined : clanWarOf(sim, actor.clan);
      if (war === undefined) return 'CLAN_NO_WAR';
      if (actor.captive !== null) return 'CAPTIVE';
      return sim.age(actor) < ADULT ? 'TOO_YOUNG' : null;
    },
    apply: (sim, _command, actor) => {
      const war = clanWarOf(sim, actor.clan!)!;
      if (war.joined === true) delete war.joined;
      else war.joined = true;
    },
  },
  buildIndustry: {
    check: (sim, { kind }, actor) => buildProblem(sim, actor, kind),
    apply: (sim, { kind }, actor) => build(sim, houseOf(sim, actor)!, kind),
  },
  staffIndustry: {
    always: true,
    check: (sim, { kind, target }, actor) => staffProblem(sim, actor, kind, target),
    apply: (sim, { kind, target }, actor) => assign(clanState(sim, actor.clan!)!, kind, target),
  },
  setClanBudget: {
    always: true,
    check: (sim, _command, actor) => (clanRank(sim, actor) === 'leader' ? null : 'CLAN_NOT_LEADER'),
    apply: (sim, { budget }, actor) => void (clanState(sim, actor.clan!)!.budget = { stipend: budget.stipend, training: budget.training, healing: budget.healing, gear: budget.gear }),
  },
  donateClan: {
    check: (sim, { amount }, actor) => donateProblem(sim, actor, amount),
    apply: (sim, { amount }, actor) => donate(sim, actor, amount),
  },
  clanGift: {
    check: (sim, { clan }, actor) => dealProblem(sim, actor, clan, ESTATE.gift),
    apply: (sim, { clan }, actor) => sendGift(sim, clanState(sim, actor.clan!)!, clanState(sim, clan)!),
  },
  clanSabotage: {
    check: (sim, { clan }, actor) => dealProblem(sim, actor, clan, ESTATE.sabotageCost),
    apply: (sim, { clan }, actor) => sabotage(sim, clanState(sim, actor.clan!)!, clanState(sim, clan)!),
  },
  clanLend: {
    always: true,
    check: (sim, { account, amount }, actor) => {
      if (clanRank(sim, actor) !== 'leader') return 'CLAN_NOT_LEADER';
      return account.kind === 'person' && account.id === String(actor.id) ? 'INVALID_VALUE'
        : loanProblem(sim, account, { kind: 'clan', id: actor.clan! }, amount, undefined, true);
    },
    apply: (sim, { account, amount }, actor) => borrow(sim, account, { kind: 'clan', id: actor.clan! }, amount),
  },
  clanLoanAnswer: {
    always: true,
    check: (sim, { grant }, actor) => {
      const ask = clanAsk(sim, actor);
      if (ask === null) return 'INVALID_VALUE';
      return grant ? loanProblem(sim, { kind: 'person', id: String(ask.person) }, { kind: 'clan', id: actor.clan! }, ask.amount, undefined, true) : null;
    },
    apply: (sim, { grant }, actor) => answerClanAsk(sim, actor, grant),
  },
  warDuty: {
    check: (sim, { choice, formation }, actor) => {
      const live = liveCall(sim);
      if (live === null || live.person.id !== actor.id) return 'DUTY_NONE';
      if (!dutyChoices(sim, live.call, live.war).includes(choice)) return 'INVALID_VALUE';
      if (formation !== undefined && !commands(sim, actor)) return 'FORMATION_NOT_ALLOWED';
      if (choice === 'stay') return null;
      if (!interruptible(actor)) return 'CHARACTER_BUSY';
      return actor.energy < DUTY.energy[choice] ? 'INSUFFICIENT_ENERGY' : null;
    },
    apply: (sim, { choice, formation }) => answerDuty(sim, choice, formation),
  },
  answerChallenge: {
    always: true,
    check: (sim, { accept, helpers }, actor) => {
      const live = liveChallenge(sim);
      if (live === null || live.me.id !== actor.id) return 'CHALLENGE_GONE';
      if (!accept || helpers.length === 0) return null;
      const able = myCandidates(sim);
      if (helpers.length > FEUD.helpers || new Set(helpers).size !== helpers.length || helpers.some((id) => !able.some((item) => item.person.id === id))) return 'PARTNER_UNAVAILABLE';
      const paid = helpers.filter((id) => able.find((item) => item.person.id === id)!.paid).length;
      return actor.coins < paid * FEUD.price ? 'INSUFFICIENT_COINS' : null;
    },
    apply: (sim, { accept, helpers }) => answerChallenge(sim, accept, helpers, (person) => power(sim, person)),
  },
  rankChallenge: {
    check: (sim, { target, board }, actor) => {
      const other = exists(sim, target);
      if (other === undefined || !MATCH_BOARDS.includes(board)) return 'INVALID_VALUE';
      return contestProblem(sim, actor, other, board);
    },
    apply: (sim, { target, board }, actor) => { playMatch(sim, actor, sim.person(target), board, (person) => power(sim, person)); },
  },
  warStrategy: {
    always: true,
    check: (sim, { strategy }, actor) => {
      const nation = ruledNation(sim, actor);
      if (nation === undefined) return 'NOT_RULER';
      return STRATEGIES.includes(strategy) ? null : 'INVALID_VALUE';
    },
    apply: (sim, { strategy }) => {
      sim.w.duty = { ...(sim.w.duty ?? { call: null, join: null, war: null }), strategy };
    },
  },
  assist: {
    always: true,
    check: (_sim, { policy }) => (range(policy.restBelow, 0, 1000) ? null : 'INVALID_VALUE'),
    apply: (sim, { policy }) => void (sim.w.player.assist = { ...policy }),
  },
  sandbox: {
    anyone: true,
    check: (_sim, { lifespanBP }) => (range(lifespanBP, 5000, 20000) ? null : 'INVALID_VALUE'),
    apply: (sim, { lifespanBP, manualBirth }) => {
      if (lifespanBP !== 10000 || manualBirth) sim.w.player.sandboxed = true;
      sim.w.settings = { lifespanBP, manualBirth };
      sim.emit('sandbox', [], { lifespanBP, manualBirth }, 2);
    },
  },
  sandboxBirth: {
    anyone: true,
    check: (sim, { parents }) => {
      if (!sim.w.settings.manualBirth) return 'SANDBOX_OFF';
      if (parents.length < 1 || parents.length > 2 || new Set(parents).size !== parents.length) return 'INVALID_VALUE';
      if (sim.living.length >= scaleOf(sim.w).cap) return 'CHARACTER_CAPACITY';
      return parents.every((id) => {
        const person = exists(sim, id);
        return person !== undefined && present(person) && sim.age(person) >= MARRIAGE_AGE;
      }) ? null : 'CHARACTER_UNAVAILABLE';
    },
    apply: (sim, { parents }) => void giveBirth(sim, parents.map((id) => sim.person(id)), sim.person(parents[0]).loc),
  },
  selectStart: {
    anyone: true,
    check: (sim, { person }) => atStart(sim) ?? (exists(sim, person)?.died === null && !inRealm(sim.person(person)) ? null : 'CHARACTER_UNAVAILABLE'),
    apply: (sim, { person }) => control(sim, sim.person(person)),
  },
  observe: {
    anyone: true,
    check: (sim) => (sim.w.month !== sim.w.startMonth ? 'START_CLOSED' : sim.w.player.id === null ? 'ALREADY_OBSERVING' : null),
    apply: (sim) => {
      sim.w.player.id = null;
      sim.w.player.chosen = false;
      Object.assign(sim.w.player, { heir: null, will: null, charge: null });
    },
  },
  createProtagonist: {
    anyone: true,
    check: (sim, { protagonist }) => {
      const closed = atStart(sim);
      if (closed !== null) return closed;
      if (sim.living.length >= scaleOf(sim.w).cap) return 'CHARACTER_CAPACITY';
      if (protagonist.mode === 'random' || protagonist.mode === 'child') {
        const couples = eligibleCouples(sim);
        return couples.length === 0 || (protagonist.couple !== null && !couples.some((item) => item.a === protagonist.couple)) ? 'NO_ELIGIBLE_FAMILY' : null;
      }
      const { name, clan, age, talent, skills, bloodline } = protagonist;
      if (!validName(name) || sim.w.people.some((person) => person.name === name.trim())) return 'INVALID_NAME';
      if (!sim.c.clans.some((item) => item.id === clan) || (bloodline !== null && !sim.c.bloodlines.some((item) => item.id === bloodline))) return 'INVALID_VALUE';
      const free = protagonist.mode === 'unrestricted';
      if (!range(age, free ? 72 : 216, free ? 720 : 360)) return 'INVALID_VALUE';
      if (![...SKILLS, ...TRAITS].every((key) => range(talent[key], 0, TALENTS.length - 1))) return 'INVALID_VALUE';
      if (!Object.values(skills).every((value) => range(value, 0, free ? 10000 : 300))) return 'INVALID_VALUE';
      return !free && creationCost(protagonist) > CREATION_POINTS ? 'CREATION_POINTS_EXCEEDED' : null;
    },
    apply: (sim, { protagonist }) => {
      if (protagonist.mode === 'random' || protagonist.mode === 'child') {
        const couples = eligibleCouples(sim);
        const couple = protagonist.couple === null ? sim.pick('creation', couples) : couples.find((item) => item.a === protagonist.couple)!;
        const parents = [sim.person(couple.a), sim.person(couple.b)];
        if (protagonist.mode === 'random') {
          const born = giveBirth(sim, parents, parents[0].loc);
          control(sim, born);
          bornHost(sim, born);
          return;
        }
        const child = raiseChild(sim, parents, parents[0].loc, sim.w.month - CHILD_START);
        control(sim, child);
        bornHost(sim, child);
        childhoodMonth(sim, child);
        return;
      }
      const clan = sim.c.get('clans', protagonist.clan);
      const leader = sim.w.clans.find((item) => item.id === clan.id)?.leader;
      const loc = leader === null || leader === undefined || inRealm(sim.person(leader)) ? sim.settlement(clan.home).province : sim.person(leader).loc;
      const person = createPerson(sim, { surname: clan.surname, name: protagonist.name.trim(), born: sim.w.month - protagonist.age, loc, clan: clan.id, parents: [] });
      for (const skill of SKILLS) person.talent[skill] = protagonist.talent[skill];
      for (const trait of TRAITS) {
        const cap = midCap(protagonist.talent[trait]);
        person.genes[trait] = [cap, cap];
      }
      person.bloodline = protagonist.bloodline;
      for (const skill of SKILLS) if ((protagonist.skills[skill] ?? 0) > 0) sim.addXp(person, skill, protagonist.skills[skill]!);
      settleChakra(person);
      settleBody(person, sim.age(person));
      // 上面加经验时身手还没长好，够不上要求的招会漏掉，长好了再领会一遍。
      for (const skill of SKILLS) sim.addXp(person, skill, 0);
      settleDeeds(person, sim.age(person));
      person.ninja = ninjaRankFor(person, sim.age(person));
      if (protagonist.mode === 'unrestricted') sim.w.player.unrestricted = true;
      control(sim, person);
    },
  },
};

const deliveryPrice = (quantity: number): number => Math.max(1, Math.ceil(quantity / 6));
/** 姓名 1–20 字，不含控制字符、双向控制符与首尾空白以外的换行。 */
export const validName = (name: string): boolean => {
  const text = name.trim();
  return text.length >= 1 && [...text].length <= 20 && text.normalize('NFC') === text && !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(text);
};

export function allyProblem(sim: Sim, ally: Person, actor: Person): string | null {
  return sim.trusted(ally.id, actor) || (ally.clan !== null && ally.clan === actor.clan) ? null : 'ALLY_UNWILLING';
}

/** 赶路中只能对途中见闻作答。 */
const roadside = (sim: Sim, command: Command): boolean =>
  command.type === 'lifeChoice' && sim.w.crossroads.some((item) => item.id === command.choice && wayside(sim, item));

/** 请这个人一起动手要不要钱，null 是请不动。 */
export const allyCost = (sim: Sim, actor: Person, ally: Person, enemies: readonly number[], mode: CombatMode): boolean | null =>
  hireCost(sim, actor, ally, enemies.map((id) => sim.person(id)), mode, allyProblem(sim, ally, actor) === null);

function checkWith(sim: Sim, command: Command): string | null {
  // 有一场打到一半：打完以前别的事都先放下。
  if (sim.w.player.duel !== undefined) return 'DUEL_PENDING';
  const spec = specs[command.type] as Spec<CommandType>;
  const { id } = sim.w.player;
  if (spec.anyone) return spec.check(sim, command, sim.w.people[0]);
  if (id === null) return 'NO_PROTAGONIST';
  const actor = sim.person(id);
  if (!spec.always) {
    if (actor.captive !== null) return 'CAPTIVE';
    if (inRealm(actor)) return 'IN_REALM';
    if (traveling(actor) && !roadside(sim, command) && command.type !== 'cancelActivity' && command.type !== 'resign' && command.type !== 'abandonContract' && command.type !== 'breakPact' && command.type !== 'dropStudy' && command.type !== 'setRenew') return 'TRAVELING';
  }
  return spec.check(sim, command, actor);
}

/** 命令能否执行；返回拒绝码或 null。不修改世界。 */
export const check = (world: World, content: Content, command: Command): string | null => checkWith(new Sim(world, content), command);

export type Outcome = { ok: true; world: World; events: GameEvent[] } | { ok: false; code: string };

/** 执行一条命令。失败时原世界不变；成功时返回新世界。 */
/** 给了 script 就是亲自打：缺指令时抛 NeedChoice，原世界不动。 */
export function execute(world: World, content: Content, command: Command, script?: DuelScript): Outcome {
  const draft = structuredClone(world);
  const sim = new Sim(draft, content);
  sim.script = script;
  const code = checkWith(sim, command);
  if (code !== null) return { ok: false, code };
  const spec = specs[command.type] as Spec<CommandType>;
  spec.apply(sim, command, sim.w.people[draft.player.id ?? 0]);
  occasions(sim, sim.events);
  storyFight(sim, sim.events);
  settleCharge(sim);
  buryMembers(sim);
  draft.revision += 1;
  return { ok: true, world: draft, events: sim.events };
}
