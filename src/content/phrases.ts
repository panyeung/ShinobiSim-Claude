// 由 npm run content 从 content/ 生成，不要手改。
import type { PhraseKey } from '../ui/phrases';

export const PHRASE_DATA: Record<PhraseKey, readonly string[]> = {
  "combat.guard": [
    "{me}收势防守。",
    "{me}稳住身形，守住门户。",
    "{me}不急着出手，先护住自己。"
  ],
  "combat.advance": [
    "{me}向{other}逼近一步。",
    "{me}朝{other}踏前一步。",
    "{me}又近了{other}一步。"
  ],
  "combat.feint": [
    "{me}虚晃一招，{other}露出破绽。",
    "{me}佯装进攻，{other}上了当，门户大开。",
    "{me}肩头一动，引得{other}露出空当。"
  ],
  "combat.assist": [
    "{me}扶起{other}。",
    "{me}把倒地的{other}拉了起来。",
    "{me}伸手把{other}拽起身来。"
  ],
  "combat.restrain": [
    "{me}制服了{other}。",
    "{me}按住了倒地的{other}。",
    "{me}将倒下的{other}牢牢压住。"
  ],
  "combat.finish": [
    "{me}了结了{other}。",
    "{me}没有给倒地的{other}留活路。",
    "{me}对倒地的{other}下了杀手。"
  ],
  "combat.retreat": [
    "{me}抽身离去。",
    "{me}寻到空隙，退出了战斗。",
    "{me}脱出了战团。"
  ],
  "combat.retreat_failed": [
    "{me}想要抽身，被拦下。",
    "{me}往后退去，又被截住。",
    "{me}没能脱身，又陷进战团。"
  ],
  "combat.taijutsu_light": [
    "{me}以「{technique}」擦中{other}，造成{damage}。",
    "{me}的「{technique}」没有吃实，只让{other}受了{damage}。",
    "{other}卸去大半力道，仍被{me}的「{technique}」带到，受了{damage}。"
  ],
  "combat.taijutsu_medium": [
    "{me}以「{technique}」击中{other}，造成{damage}。",
    "{other}没能避开{me}的「{technique}」，受了{damage}。",
    "{me}一记「{technique}」打在{other}身上，造成{damage}。"
  ],
  "combat.taijutsu_heavy": [
    "{me}以「{technique}」重重击中{other}，造成{damage}。",
    "{me}的「{technique}」结结实实落在{other}身上，造成{damage}。",
    "{other}被{me}的「{technique}」打得站立不稳，受了{damage}。"
  ],
  "combat.taijutsu_miss": [
    "{me}以「{technique}」攻向{other}，落空。",
    "{other}闪开了{me}的「{technique}」。",
    "{me}的「{technique}」慢了半拍，没有碰到{other}。"
  ],
  "combat.ninjutsu_light": [
    "{me}以「{technique}」擦中{other}，造成{damage}。",
    "{me}的「{technique}」大半落空，余势仍伤到{other}，造成{damage}。",
    "{other}避开了{me}的「{technique}」的锋头，还是受了{damage}。"
  ],
  "combat.ninjutsu_medium": [
    "{me}以「{technique}」击中{other}，造成{damage}。",
    "{me}抬手便是「{technique}」，{other}躲闪不及，受了{damage}。",
    "{me}的「{technique}」追上{other}，造成{damage}。"
  ],
  "combat.ninjutsu_heavy": [
    "{me}以「{technique}」重重击中{other}，造成{damage}。",
    "{me}的「{technique}」正中{other}，造成{damage}。",
    "{other}没能躲开，被{me}的「{technique}」打个正着，受了{damage}。"
  ],
  "combat.ninjutsu_miss": [
    "{me}以「{technique}」攻向{other}，落空。",
    "{me}使出「{technique}」，{other}已经不在原处。",
    "{other}看破了{me}的「{technique}」，没有受伤。"
  ],
  "combat.genjutsu_light": [
    "{me}以「{technique}」扰动{other}，造成{damage}。",
    "{other}在{me}的「{technique}」里恍惚了一瞬，受了{damage}。",
    "{other}很快挣脱{me}的「{technique}」，只受了{damage}。"
  ],
  "combat.genjutsu_medium": [
    "{me}以「{technique}」击中{other}，造成{damage}。",
    "{other}陷进{me}的「{technique}」，受了{damage}。",
    "{me}的「{technique}」乱了{other}的心神，造成{damage}。"
  ],
  "combat.genjutsu_heavy": [
    "{me}以「{technique}」重创{other}，造成{damage}。",
    "{other}在{me}的「{technique}」里分不清真假，受了{damage}。",
    "{me}的「{technique}」牢牢困住{other}的心神，造成{damage}。"
  ],
  "combat.genjutsu_miss": [
    "{me}以「{technique}」攻向{other}，落空。",
    "{other}没有被{me}的「{technique}」迷住。",
    "{me}施展「{technique}」，{other}不为所动。"
  ],
  "combat.other_light": [
    "{me}以「{technique}」擦中{other}，造成{damage}。",
    "{me}的「{technique}」偏了几分，{other}受了{damage}。",
    "{me}使出「{technique}」，{other}略受{damage}。"
  ],
  "combat.other_medium": [
    "{me}以「{technique}」击中{other}，造成{damage}。",
    "{other}着了{me}的「{technique}」，受了{damage}。",
    "{me}看准时机使出「{technique}」，{other}受了{damage}。"
  ],
  "combat.other_heavy": [
    "{me}以「{technique}」重重击中{other}，造成{damage}。",
    "{me}的「{technique}」正中要害，{other}受了{damage}。",
    "{me}一记「{technique}」打实，{other}吃了{damage}。"
  ],
  "combat.other_miss": [
    "{me}以「{technique}」攻向{other}，落空。",
    "{other}识破了{me}的「{technique}」，避了过去。",
    "{me}使出「{technique}」，差了一点，{other}没有受伤。"
  ],
  "combat.tool_hit": [
    "{me}甩出{technique}，打中{other}，造成{damage}。",
    "{me}的{technique}正中{other}，{other}受了{damage}。",
    "{me}抬手掷出{technique}，{other}避让不及，受了{damage}。"
  ],
  "combat.tool_miss": [
    "{me}的{technique}擦着{other}飞过。",
    "{me}掷出{technique}，被{other}闪开了。",
    "{me}的{technique}落了空，{other}毫发无伤。"
  ],
  "combat.tool_pill": [
    "{me}咬碎一粒兵粮丸，气力回来了些。",
    "{me}吞下兵粮丸，重新站稳。",
    "{me}趁隙服了兵粮丸。"
  ],
  "combat.tool_ward": [
    "{me}抖开结界卷，替身边的人各挡一层。",
    "{me}展开结界卷，一道光幕落在己方身前。",
    "{me}掷下结界卷，同伴都得了遮护。"
  ],
  "event.protagonist": [
    "故事从{me}开始讲起。",
    "这部编年史记的是{me}。",
    "先从{me}这个人记起。"
  ],
  "event.taken_in": [
    "{me}没了父母，{other}把人接到身边照看。",
    "{other}把无人照看的{me}领回了家。",
    "从这时起，{me}由{other}照看。"
  ],
  "event.control_inherited": [
    "{other}接过了{me}的人生。",
    "{me}的故事停下了，往下记{other}。",
    "这支笔从{me}身上移到了{other}身上。"
  ],
  "event.control_retired": [
    "{me}退隐，再无人继承这个故事。",
    "{me}退了下来，这个故事没有人接着走。",
    "{me}就此归隐，编年史停在这里。"
  ],
  "event.control_ended": [
    "{me}去世，再无人继承这个故事。",
    "{me}走了，这个故事没有人接着走。",
    "{me}离世，编年史停在这里。"
  ],
  "event.death_age": [
    "{me}去世，享年{age}。",
    "{me}寿终，活了{age}。",
    "{me}走完了一生，享年{age}。",
    "{me}年老离世，享年{age}。"
  ],
  "event.death_illness": [
    "{me}去世，享年{age}，因病。",
    "{me}病故，享年{age}。",
    "{me}一病不起，去世时{age}。",
    "{me}没能熬过这场病，活了{age}。"
  ],
  "event.death_combat": [
    "{me}去世，享年{age}，死于战斗。",
    "{me}在交手中丧命，享年{age}。",
    "{me}没能从战斗中活下来，享年{age}。"
  ],
  "event.awakening": [
    "{me}经历了{path}。",
    "{me}身上显出了{path}。",
    "{me}迎来了{path}。"
  ],
  "event.omen_ruin": [
    "{me}路过{place}，听见里头有东西低低地响，像在翻书。",
    "{me}在{place}外站了一会儿，忽然想起一件自己从没经历过的事。",
    "{me}梦见{place}深处有一盏不灭的小灯，醒来还记得它的方向。"
  ],
  "event.omen_creature": [
    "{me}觉得{creature}隔着林子看了自己很久，没有走开。",
    "{me}夜里听见{creature}在屋外绕了一圈，天亮只留下一串印子。",
    "{me}发现{creature}远远跟了自己一段路，像是在掂量什么。"
  ],
  "event.omen_scroll": [
    "{me}在{town}听学院的人压低声音说起一卷禁书。",
    "{me}看见{town}学院有一只上了三道锁的匣子，没人肯说里面是什么。",
    "{me}在{town}碰见一个读过禁卷的人，对方的话说到一半就停了。"
  ],
  "event.scroll_studied": [
    "{me}在{town}付了钱，读完了禁卷，好几夜没有合眼。",
    "{me}在{town}学院的灯下读禁卷，读完时手还在发抖。",
    "{me}把{town}那卷禁书从头读到尾，出门时觉得天色不对。"
  ],
  "event.scroll_passed": [
    "{me}在{town}拿到了学院从{other}手里收回来的禁卷抄本；没了抄本，{other}渐渐记不清那些字。",
    "{me}在{town}读到了禁卷。抄本原在{other}手里，交出去以后，{other}就再也背不全了。",
    "{me}接过{other}交还给{town}学院的那份禁卷读完；{other}日后只记得零碎几句。"
  ],
  "event.pact_renewed": [
    "{me}与{patron}的兽契到期，又续了一轮。想让它到期就散，可在秘境一页关掉续约。",
    "{me}照旧供着{patron}，约期满了兽契接着算。不想续可在秘境一页关掉。",
    "{me}与{patron}续了兽契。续约可在秘境一页关掉。"
  ],
  "event.study_begun": [
    "{me}自掏钱在学院里钻研起{knowledge}来。",
    "{me}决心把{knowledge}琢磨出来。",
    "{me}向学院交了钱，开始钻研{knowledge}。"
  ],
  "event.refine_begun": [
    "{me}开始精研{knowledge}。",
    "{me}觉得{knowledge}还有没说透的地方，动手精研。",
    "{me}在学院里从头推敲{knowledge}。"
  ],
  "event.study_dropped": [
    "{me}搁得太久，对{knowledge}的钻研作罢了。",
    "{me}许久没有顾上{knowledge}，先前的心得都散了。",
    "{me}放下了{knowledge}，从前攒的工夫作废。"
  ],
  "event.knowledge_refined": [
    "{me}在{town}把{knowledge}精研透了，写成一部注本。",
    "{me}在{town}精研{knowledge}有成。",
    "{me}在{town}给{knowledge}补上了前人没说透的一层。"
  ],
  "event.offering_made": [
    "{me}给{patron}摆了一份供奉。",
    "{me}在{patron}常在的地方放下一碗热饭。",
    "{me}又向{patron}供了一回。"
  ],
  "event.scroll_backlash": [
    "{me}守着禁卷上的字太久，一夜之间全忘了，醒来时满身是伤。",
    "{me}遭了禁卷反噬，那些字从脑子里烧过去，再也读不进了。",
    "{me}在灯下忽然吐了血；禁卷没有认下这个读它的人。"
  ],
  "event.awakening_weakened": [
    "{me}的{path}开始衰退。",
    "{me}察觉{path}的力量不如从前。",
    "{me}身上的{path}一天天淡下去。"
  ],
  "event.awakening_ended": [
    "{me}失去了{path}的力量。",
    "{me}身上的{path}散尽了。",
    "{me}再也使不出{path}的力量。"
  ],
  "event.awakening_buried": [
    "{me}带走了{path}的力量。",
    "{me}身上的{path}随人一起去了。",
    "{me}一死，{path}的力量也跟着没了。"
  ],
  "event.artifact_inherited": [
    "{other}继承了{me}的{artifact}。",
    "{me}留下的{artifact}，到了{other}手里。",
    "{other}收起了{me}留下的{artifact}。"
  ],
  "event.artifact_gifted": [
    "{me}把{artifact}赠给{other}。",
    "{me}将{artifact}交到{other}手中。",
    "{me}解下{artifact}，送给了{other}。"
  ],
  "event.artifact_recovered": [
    "{me}从遗迹深处取回了{artifact}。",
    "{me}把{artifact}带出了遗迹。",
    "{me}在遗迹里重新找回了{artifact}。"
  ],
  "event.artifact_lost": [
    "{artifact}随{me}的死下落不明。",
    "{me}一死，{artifact}不知去向。",
    "{me}死后，再没有人见到{artifact}。"
  ],
  "event.artifact_given": [
    "{me}得到了{artifact}。",
    "{me}从此有了{artifact}。",
    "{me}收下了{artifact}。"
  ],
  "event.artifact_found": [
    "{me}在{where}中得到{artifact}。",
    "{me}从{where}里带出了{artifact}。",
    "{me}在{where}里寻到了{artifact}。"
  ],
  "event.artifact_destroyed": [
    "{artifact}毁于遗迹坍塌。",
    "遗迹坍下来，{artifact}也毁了。",
    "{artifact}碎在坍塌的遗迹里。"
  ],
  "event.captured": [
    "{me}被{other}俘获。",
    "{me}落在了{other}手里。",
    "{me}不敌{other}，被拿住了。"
  ],
  "event.captive_released": [
    "{me}获释。",
    "{me}被放走了。",
    "{me}重新得了自由。"
  ],
  "event.captive_released_ransomed": [
    "{me}交了赎金，获释。",
    "{me}的赎金送到，人放了出来。",
    "{me}这边钱货两清，重得自由。"
  ],
  "event.captive_released_redeemed": [
    "{me}有人出钱，赎了出来。",
    "{me}被人赎了出来。",
    "{me}的看守收了钱，放了人。"
  ],
  "event.captive_released_persuaded": [
    "{me}被说动，放下了敌意，获释。",
    "{me}听对方一番话说开，从此不愿再为敌。",
    "{me}听了劝，对方也就放了人。"
  ],
  "event.captive_released_bartered": [
    "{me}以一招相授，换得自由。",
    "{me}传出一招本事，对方依约放人。",
    "{me}用手艺换了自己这条路。"
  ],
  "event.captive_released_yielded": [
    "{me}低头认输，被放了出来。名声扫了地。",
    "{me}认了输，对方这才放人。这事很快传开。",
    "{me}服了软，换得脱身，脸面却丢了。"
  ],
  "event.captive_released_captor_left": [
    "{me}的看守去了带不走人的地方，人脱了身。",
    "{me}见看守的人不见了踪影，自己走了。",
    "{me}无人看管，就此脱身。"
  ],
  "event.ransom_paid": [
    "{me}赎身一事，付出了{coins}。",
    "{me}的赎金是{coins}。",
    "{me}换回自由，花了{coins}。"
  ],
  "event.persuade_failed": [
    "{me}听完劝说，不为所动。",
    "{me}把脸别了过去，没有答应。",
    "{me}被劝了半天，还是不肯。"
  ],
  "event.captive_released_captor_died": [
    "{me}在看守者死去后得以脱身。",
    "{me}脱了身，看守的人已经死去。",
    "{me}等来看守者的死讯，得了自由。"
  ],
  "event.captive_released_captor_captured": [
    "{me}在看守者自己被俘后得以脱身。",
    "{me}脱了身，看守的人反被拿住。",
    "{me}因看守者落网而重得自由。"
  ],
  "event.war_standoff": [
    "{winner}在{town}一带占了上风，{loser}退走，这一回没有折损兵丁（{toll}）。",
    "{loser}避而不战，{winner}占了{town}外的上风，死伤{toll}。",
    "{winner}与{loser}在{town}对峙了一个月，{loser}先退，死伤{toll}。"
  ],
  "event.captive_released_truce": [
    "{me}随换回的战俘一起回来了。",
    "{me}等到罢兵，被放了回来。",
    "{me}在两边换俘时重得自由。"
  ],
  "event.captive_released_sentenced": [
    "{me}服过劳役，获释。",
    "{me}的劳役期满，放了出来。",
    "{me}做完了罚的活，重得自由。"
  ],
  "event.escape_succeeded": [
    "{me}从{other}手中逃脱。",
    "{me}从{other}的看守下脱了身。",
    "{me}寻到空子，甩开了{other}。"
  ],
  "event.escape_failed": [
    "{me}试图逃脱，没有成功（成算{chance}）。",
    "{me}想脱身，没能走成（成算{chance}）。",
    "{me}那一回没逃掉，成算本是{chance}。"
  ],
  "event.injury_healed": [
    "{me}的{areas}伤势痊愈。",
    "{me}的{areas}养好了。",
    "{me}伤过的{areas}，如今已经无碍。"
  ],
  "event.illness": [
    "{me}患上{illness}。",
    "{me}染上了{illness}。",
    "{me}得了{illness}。"
  ],
  "event.illness_bad": [
    "{me}患上{illness}，病情不轻。",
    "{me}得了{illness}，来势不轻。",
    "{me}染上{illness}，病得不轻。"
  ],
  "event.illness_grave": [
    "{me}患上{illness}，病情危重。",
    "{me}得了{illness}，已到危急的地步。",
    "{me}染上{illness}，性命难保。"
  ],
  "event.illness_ended": [
    "{me}的{illness}好了。",
    "{me}的{illness}退了。",
    "{me}熬过了{illness}。"
  ],
  "event.outbreak": [
    "{place}出现热病，最早病倒的是{me}。",
    "{me}在{place}最先染上热病，病气传开了。",
    "热病在{place}起头，头一个倒下的是{me}。"
  ],
  "event.treatment_better": [
    "{me}为{other}医治{ailment}，有所好转。",
    "{me}替{other}看{ailment}，见了效。",
    "{me}治过之后，{other}的{ailment}轻了些。"
  ],
  "event.treatment_same": [
    "{me}为{other}医治{ailment}，未见起色。",
    "{me}替{other}看{ailment}，没有见效。",
    "{me}治过之后，{other}的{ailment}还是老样子。"
  ],
  "event.treatment_self_better": [
    "{me}为自己医治{ailment}，有所好转。",
    "{me}给自己治{ailment}，见了效。",
    "{me}动手医自己的{ailment}，好了一些。"
  ],
  "event.treatment_self_same": [
    "{me}为自己医治{ailment}，未见起色。",
    "{me}给自己治{ailment}，没有见效。",
    "{me}医了自己的{ailment}，还是老样子。"
  ],
  "event.food_shortage": [
    "{town}粮食不够吃了。",
    "{town}的存粮见了底。",
    "{town}的米缸空了大半。"
  ],
  "event.realm_entered": [
    "{me}踏入{realm}。",
    "{me}走进了{realm}。",
    "{me}跨进了{realm}的入口。"
  ],
  "event.realm_left": [
    "{me}离开了{realm}。",
    "{me}从{realm}里走了出来。",
    "{me}寻着来路，回出了{realm}。"
  ],
  "event.realm_left_ejected": [
    "{me}离开了{realm}，是被驱逐出来的。",
    "{me}被{realm}赶了出来。",
    "{me}在{realm}待不住，被逐了出来。"
  ],
  "event.realm_left_timeout": [
    "{me}离开了{realm}，入口不再容人停留。",
    "{me}见{realm}的入口将闭，只得退出。",
    "{me}没能在{realm}久留，入口容不下了。"
  ],
  "event.realm_left_visitor_died": [
    "{me}离开了{realm}，以死亡的方式。",
    "{me}死在{realm}，没有走着出来。",
    "{me}进了{realm}，再没能活着回来。"
  ],
  "event.realm_trapped": [
    "{me}被困在{realm}，至少{span}。",
    "{me}陷在{realm}里，少说要{span}。",
    "{me}出不了{realm}，至少得熬{span}。"
  ],
  "event.realm_trial_passed": [
    "{me}通过了{realm}的试炼。",
    "{me}过了{realm}的试炼。",
    "{me}经住了{realm}的考验。"
  ],
  "event.realm_trial_failed": [
    "{me}没能通过{realm}的试炼。",
    "{me}在{realm}的试炼里败下阵来。",
    "{me}没经住{realm}的考验。"
  ],
  "event.promoted": [
    "{me}升为{rank}。",
    "{me}凭实力和实绩当上了{rank}。",
    "{me}从今天起是{rank}。"
  ],
  "event.talent_raised": [
    "{me}忽然开了窍，{skill}天赋升到{grade}。",
    "{me}在{skill}上有所顿悟，天赋升到{grade}。",
    "{me}像是换了个人，{skill}天赋升到了{grade}。"
  ],
  "event.qualified": [
    "{me}获得{rank}{career}资格。",
    "{me}通过考核，成了{rank}{career}。",
    "{me}拿到了{rank}{career}的资格。"
  ],
  "event.pact_made": [
    "{me}与{patron}立下{pact}。",
    "{me}同{patron}结下了{pact}。",
    "{me}应了{patron}的条件，订下{pact}。"
  ],
  "event.pact_breached": [
    "{me}没能按时供奉{patron}（{times}）。",
    "{me}误了给{patron}的供奉（{times}）。",
    "{me}失了{patron}的约（{times}）。"
  ],
  "event.pact_ended": [
    "{me}与{patron}的{pact}终止。",
    "{me}和{patron}之间的{pact}就此作罢。",
    "{me}与{patron}的{pact}不再作数。"
  ],
  "event.pact_ended_fulfilled": [
    "{me}与{patron}的{pact}期满。",
    "{me}守满了同{patron}的{pact}。",
    "{me}和{patron}的{pact}到了期。"
  ],
  "event.pact_ended_broken": [
    "{me}与{patron}的{pact}破裂。",
    "{me}一再失约，同{patron}的{pact}断了。",
    "{me}与{patron}的{pact}因失约作废。"
  ],
  "event.travel_started": [
    "{me}启程前往{place}，路上要{span}。",
    "{me}动身去{place}，要走{span}。",
    "{me}上路了，去{place}有{span}的路程。",
    "{me}收拾行装往{place}去，{span}后能到。"
  ],
  "event.arrived": [
    "{me}抵达{place}。",
    "{me}到了{place}。",
    "{me}一路走来，到了{place}。",
    "{me}走完这段路，进了{place}。"
  ],
  "event.teaching_started": [
    "{me}开始教{other}{skill}。",
    "{me}答应教{other}{skill}。",
    "{me}收{other}做学生，教{skill}。"
  ],
  "event.teaching_finished": [
    "{me}跟随{other}学完了{skill}课程。",
    "{me}在{other}门下学完了{skill}。",
    "{me}把{other}教的{skill}学完了。"
  ],
  "event.technique_learned": [
    "{me}领会了「{technique}」。",
    "{me}练成了「{technique}」。",
    "{me}自己琢磨出了「{technique}」的门道。"
  ],
  "event.technique_taught": [
    "{me}从{other}处学到秘传「{technique}」。",
    "{me}得{other}传授秘传「{technique}」。",
    "{me}承{other}亲授，学得秘传「{technique}」。"
  ],
  "event.training_stopped_coins": [
    "{me}付不起苦修的开销，停了下来。",
    "{me}钱不够用，苦修只好作罢。",
    "{me}手头见底，停了苦修。"
  ],
  "event.training_stopped_tired": [
    "{me}精疲力尽，停下了修行。",
    "{me}练到没了力气，只好停下。",
    "{me}实在撑不住，把修行放下了。"
  ],
  "event.training_done": [
    "{me}结束了{skill}修习。",
    "{me}这一段{skill}练完了。",
    "{me}按时练完了{skill}。"
  ],
  "event.rest_done": [
    "{me}休养完毕。",
    "{me}歇够了。",
    "{me}养足了精神。"
  ],
  "event.couple_formed": [
    "{me}与{other}结为伴侣。",
    "{me}和{other}成了一家人。",
    "{me}与{other}结了亲。",
    "{me}和{other}决定一起过日子。"
  ],
  "event.couple_ended": [
    "{me}与{other}分开了。",
    "{me}和{other}不再是伴侣。",
    "{me}与{other}各过各的了。"
  ],
  "event.birth": [
    "{me}与{other}迎来了孩子{child}。",
    "{me}和{other}有了孩子，取名{child}。",
    "{me}与{other}的孩子出生了，叫{child}。",
    "{me}和{other}家里添了{child}。"
  ],
  "event.birth_alone": [
    "{me}出生。",
    "{me}来到了世上。",
    "{me}降生了。"
  ],
  "event.expecting": [
    "{me}与{other}即将迎来孩子。",
    "{me}和{other}要有孩子了。",
    "{me}与{other}就要添一个孩子。"
  ],
  "event.newcomer": [
    "{me}来到{town}定居，擅长{skill}。",
    "{me}搬到{town}落脚，长于{skill}。",
    "{me}在{town}安了家，看家本领是{skill}。"
  ],
  "event.gift_given": [
    "{me}给{other}送了一份心意。",
    "{me}挑了件东西送给{other}。",
    "{me}带着礼物去看{other}。",
    "{me}把备好的东西交到{other}手里。"
  ],
  "event.trained_together": [
    "{me}和{other}一起练了一场功。",
    "{me}与{other}结伴练功，练到收工才散。",
    "{me}和{other}对着练了许久，彼此指点。",
    "{me}约上{other}一道下场练功。"
  ],
  "event.match_arrived": [
    "{me}经人说合，从外省来和{other}相看。",
    "{me}应媒人之请，来到{other}住的地方。",
    "{me}听了媒人的话，动身来见{other}。"
  ],
  "event.match_left": [
    "{me}久没有等到{other}的音信，回原籍去了。",
    "{me}见{other}一直不来往，收拾行装回乡了。",
    "{me}在此地住了许久，和{other}没了往来，回家乡去了。"
  ],
  "event.good_time": [
    "{me}和{other}相处得很愉快。",
    "{me}和{other}聊到很晚才散。",
    "{me}和{other}说得投机。",
    "{me}和{other}一道坐了许久，有说有笑。"
  ],
  "event.bad_time": [
    "{me}和{other}话不投机。",
    "{me}和{other}没说几句就各自走开了。",
    "{me}和{other}说着说着争了起来。",
    "{me}和{other}见了面，彼此都没有好脸色。"
  ],
  "event.combat_spar_win": [
    "{me}在{place}与{other}切磋，{lead}一方胜出",
    "{me}与{other}在{place}过招，{lead}一方占了上风",
    "{me}在{place}同{other}比试，胜的是{lead}一方"
  ],
  "event.combat_spar_lose": [
    "{me}在{place}与{other}切磋，{lead}一方落败",
    "{me}与{other}在{place}过招，{lead}一方输了",
    "{me}在{place}同{other}比试，{lead}一方没能取胜"
  ],
  "event.combat_spar_draw": [
    "{me}在{place}与{other}切磋，未分胜负",
    "{me}在{place}同{other}比试，谁也没有占到便宜"
  ],
  "event.combat_spar_escaped": [
    "{me}在{place}与{other}切磋，{lead}一方脱身而去",
    "{me}在{place}同{other}比试，{lead}一方中途退走"
  ],
  "event.combat_fight_win": [
    "{me}在{place}与{other}交手，{lead}一方胜出",
    "{me}与{other}在{place}动了真格，{lead}一方得胜",
    "{me}在{place}对上{other}，打赢的是{lead}一方"
  ],
  "event.combat_fight_lose": [
    "{me}在{place}与{other}交手，{lead}一方落败",
    "{me}与{other}在{place}动了真格，{lead}一方败下阵来",
    "{me}在{place}对上{other}，{lead}一方没能打赢"
  ],
  "event.combat_fight_draw": [
    "{me}在{place}与{other}交手，未分胜负",
    "{me}在{place}对上{other}，谁也没能胜过谁"
  ],
  "event.combat_fight_escaped": [
    "{me}在{place}与{other}交手，{lead}一方脱身而去",
    "{me}在{place}对上{other}，{lead}一方且战且退，走脱了"
  ],
  "event.combat_deaths": [
    "{dead}死于此战",
    "{dead}没能活着离开",
    "{dead}当场丧命"
  ],
  "event.contract_created": [
    "{town}发布了{kind}合约，酬金{pay}。",
    "{town}贴出{kind}合约，出价{pay}。",
    "{town}有一份{kind}合约待人来接，酬金{pay}。",
    "{town}出{pay}，招人接一份{kind}合约。"
  ],
  "event.work_offered": [
    "{town}有人找上门，问{me}肯不肯接{kind}合约。",
    "{town}的人寻到{me}跟前，想托一份{kind}合约。",
    "{town}捎话给{me}：有一份{kind}合约，先给你留着。"
  ],
  "event.contract_accepted": [
    "{me}接下{town}的{kind}合约。",
    "{me}应下了{town}的{kind}合约。",
    "{me}从{town}领了一份{kind}合约。"
  ],
  "event.contract_loaded": [
    "{me}在{town}装上{goods}。",
    "{me}到{town}取了{goods}。",
    "{me}在{town}点清{goods}，装好待运。"
  ],
  "event.contract_completed": [
    "{me}完成{town}的{kind}合约，得{pay}。",
    "{me}把{town}的{kind}合约办妥，领到{pay}。",
    "{me}交了{town}的{kind}合约，收下{pay}。",
    "{me}做完{town}的{kind}合约，酬金{pay}到手。"
  ],
  "event.contract_ended": [
    "{town}的一份{kind}合约结束。",
    "{town}那份{kind}的活计了结了。",
    "{town}的{kind}合约到此为止。"
  ],
  "event.contract_ended_taker_died": [
    "{town}的一份{kind}合约作罢，接下它的人去世了。",
    "{town}那份{kind}合约没了下文，接手的人已死。",
    "{town}的{kind}合约落空，接下的人不在了。"
  ],
  "event.contract_ended_expired": [
    "{town}的一份{kind}合约无人接取而过期。",
    "{town}的{kind}合约过了期限，始终没有人接。",
    "{town}收回一份{kind}合约，没有等到接它的人。"
  ],
  "event.contract_ended_late": [
    "{town}的一份{kind}合约逾期未完成。",
    "{town}的{kind}合约过了期限，还没有办成。",
    "{town}的{kind}合约误了期。"
  ],
  "event.contract_ended_abandoned": [
    "{town}的一份{kind}合约被放弃。",
    "{town}那份{kind}合约，接手的人不做了。",
    "{town}的{kind}合约半途丢下了。"
  ],
  "event.contract_ended_retreated": [
    "{town}的一份{kind}合约中途撤下了。",
    "{town}的{kind}合约没办成，带队的先护着人撤了。",
    "{town}那份{kind}合约在撤退中落了空。"
  ],
  "event.contract_ended_robbed": [
    "{town}的一份{kind}合约在路上被劫。",
    "{town}的{kind}合约落空，货在路上被抢。",
    "{town}那份{kind}的货半道遭劫，合约作罢。"
  ],
  "event.contract_ended_beaten": [
    "{town}的一份{kind}合约因不敌对方而作罢。",
    "{town}的{kind}合约没办成，接手的人打不过。",
    "{town}那份{kind}合约，败给对手后作罢。"
  ],
  "event.contract_ended_botched": [
    "{town}的{kind}合约办砸了，到此作罢。",
    "{kind}的事没有办成，{town}收回了合约。",
    "{town}另想办法去了，{kind}的合约不再作数。"
  ],
  "event.contract_ended_exposed": [
    "{town}的一份{kind}合约因败露而作废。",
    "{town}的{kind}合约露了底，只能作废。",
    "{town}那份{kind}合约因行迹败露而告吹。"
  ],
  "event.contract_ended_target_died": [
    "{town}的一份{kind}合约因当事人去世而作罢。",
    "{town}的{kind}合约落空，要办的人已死。",
    "{town}那份{kind}合约不必办了，当事人故去了。"
  ],
  "event.contract_ended_reunited": [
    "{town}的一份{kind}合约作罢，两人已经重逢。",
    "{town}的{kind}合约不必办了，两人已见了面。",
    "{town}那份{kind}合约作废，人已自行团聚。"
  ],
  "event.contract_ended_withdrawn": [
    "{town}的一份{kind}合约撤回了。",
    "{town}收回了那份{kind}合约。",
    "{town}的{kind}合约被发布的人撤下了。"
  ],
  "event.contract_ended_target_held": [
    "{town}的一份{kind}合约作罢，人已被别人拿下。",
    "{town}的{kind}合约作废，目标已落在别人手里。",
    "{town}那份{kind}合约晚了一步，人已被拿住。"
  ],
  "event.contract_ended_moved_on": [
    "{town}的一份{kind}合约作罢，当事人已经离开。",
    "{town}的{kind}合约落空，当事人走了。",
    "{town}那份{kind}合约办不成了，人已不在原处。"
  ],
  "event.contract_ended_settled": [
    "{town}的一份{kind}合约作罢，两人自己和好了。",
    "{town}的{kind}合约不必办了，两人已经和好。",
    "{town}那份{kind}合约作废，两家自己讲和了。"
  ],
  "event.patrol_injury": [
    "{me}巡逻时伤到{area}。",
    "{me}在巡逻时负了伤，伤在{area}。",
    "{me}巡了一趟，{area}带着伤回来。"
  ],
  "event.ambush_repelled": [
    "{me}护送途中遇上劫匪，将其打退。",
    "{me}护着货打退了拦路的劫匪。",
    "{me}在护送途中击退劫匪，货物无失。"
  ],
  "event.ambush_robbed": [
    "{me}护送途中遇上劫匪，寡不敌众，货物被抢走。",
    "{me}护送时遭劫，没能保住货物。",
    "{me}敌不过劫匪，眼看货物被抬走。"
  ],
  "event.person_found": [
    "{me}在{place}找到了{other}。",
    "{me}在{place}寻着了{other}。",
    "{me}一路打听，终于在{place}见到{other}。"
  ],
  "event.lead_found": [
    "{me}扑了个空，听人说{other}去了{place}。",
    "{me}没寻着人，只问到{other}往{place}去了。",
    "{me}打听到{other}去了{place}，人还没寻着。"
  ],
  "event.mediated": [
    "{me}居中调解，{other}与{third}终于肯坐下来喝一杯。",
    "{me}从中说和，{other}与{third}总算解开了结。",
    "{me}两头劝解，{other}和{third}肯讲和了。"
  ],
  "event.mediated_failed": [
    "{me}居中调解，{other}与{third}不欢而散，只好改日再谈。",
    "{me}从中说和，{other}与{third}谁也不肯让。",
    "{me}劝了一场，{other}和{third}仍旧僵着。"
  ],
  "event.sentenced": [
    "{me}被{other}押到{town}受审。",
    "{me}被{other}捉住，送到{town}听审。",
    "{me}由{other}押着进了{town}受审。"
  ],
  "event.infiltrated_done": [
    "{me}潜入{town}，摸清了底细。",
    "{me}混进{town}，把内情查清了。",
    "{me}在{town}暗中走了一遭，带回了实情。"
  ],
  "event.infiltrated_hurt": [
    "{me}潜入{town}，行迹败露，负伤逃出。",
    "{me}在{town}露了行迹，带着伤脱身。",
    "{me}潜进{town}被发觉，拼着受伤逃了出来。"
  ],
  "event.infiltrated_caught": [
    "{me}潜入{town}，被人识破。",
    "{me}潜进{town}，叫人认了出来。",
    "{me}在{town}的伪装被当面揭穿。"
  ],
  "event.rumor": [
    "听{other}说：{news}。",
    "{other}说起，{news}。",
    "听{other}提到，{news}。",
    "据{other}说，{news}。"
  ],
  "event.ruin_explored": [
    "{me}探索{ruin}。",
    "{me}在{ruin}里走了一遭。",
    "{me}进{ruin}探看了一番。"
  ],
  "event.ruin_explored_loot": [
    "{me}探索{ruin}，发现了文物。",
    "{me}在{ruin}里找到了一件文物。",
    "{me}从{ruin}带回一件古物。"
  ],
  "event.ruin_explored_open": [
    "{me}探索{ruin}，打开了封印。",
    "{me}解开了{ruin}的封印。",
    "{me}在{ruin}深处破开了封印。"
  ],
  "event.ruin_explored_recover": [
    "{me}探索{ruin}，取回了封存的文物。",
    "{me}从{ruin}取回了早先封存的文物。",
    "{me}进{ruin}，把封着的旧物带了出来。"
  ],
  "event.ruin_explored_lore": [
    "{me}探索{ruin}，读到一些旧日的刻文。",
    "{me}在{ruin}里辨认出几段旧刻文。",
    "{me}在{ruin}的石刻前读了许久。"
  ],
  "event.ruin_explored_wound": [
    "{me}探索{ruin}，负伤而归。",
    "{me}在{ruin}里受了伤。",
    "{me}带着伤从{ruin}退了出来。"
  ],
  "event.ruin_opened": [
    "{me}打开了{ruin}，通往{realm}的入口显现。",
    "{me}开启{ruin}，通向{realm}的门户现了出来。",
    "{me}打开{ruin}，眼前是通往{realm}的路。"
  ],
  "event.ruin_collapsed": [
    "{ruin}坍塌了。",
    "{ruin}塌成了一堆乱石。",
    "{ruin}轰然倒塌。"
  ],
  "event.creature_slain": [
    "{me}杀死了{creature}。",
    "{me}除掉了{creature}。",
    "{me}亲手了结了{creature}。"
  ],
  "event.creature_mauled": [
    "{me}被{creature}所伤。",
    "{me}遇上{creature}，负了伤。",
    "{me}没能躲开{creature}，带伤脱身。"
  ],
  "event.creature_repelled": [
    "{me}赶走了{creature}。",
    "{me}把{creature}逼退了。",
    "{me}同{creature}周旋一场，将其赶跑。"
  ],
  "event.creature_saved": [
    "{me}赶走了{creature}，护住了{other}。",
    "{me}挡在{other}前面，把{creature}赶走了。",
    "{me}从{creature}跟前救下了{other}。"
  ],
  "event.clan_leader": [
    "{me}成为{clan}之首。",
    "{me}接掌了{clan}。",
    "{me}做了{clan}的家主。"
  ],
  "event.kage_named": [
    "{me}当上{nation}的{title}。",
    "{me}接过印信，做了{nation}的{title}。",
    "{me}受众人推举，成了{nation}的{title}。",
    "{me}坐上{nation}的{title}之位。",
    "{me}自此是{nation}的{title}。"
  ],
  "event.kage_taken": [
    "{me}胜过{other}，当上{nation}的{title}。",
    "{me}取代{other}，做了{nation}的{title}。",
    "{me}从{other}手里接下{nation}{title}之位。",
    "{me}争过了{other}，成了{nation}的{title}。",
    "{me}压过{other}一头，做了{nation}的{title}。"
  ],
  "event.kage_refused": [
    "{me}向{other}争{title}之位，没能胜过。",
    "{me}没能从{other}手里接过{title}之位。",
    "{me}向{other}讨{title}之位，空手而回。",
    "{me}与{other}争{title}之位，落了下风。",
    "{me}想接{title}之位，{other}仍坐得稳稳的。"
  ],
  "event.office_taken": [
    "{me}取代{other}，主事{town}。",
    "{me}接手{town}，{other}就此卸任。",
    "{me}胜过{other}，接过了{town}的事务。"
  ],
  "event.office_refused": [
    "{me}向{town}自荐主事，没能胜过{other}。",
    "{me}想接手{town}的事务，众人仍推{other}。",
    "{me}落了选，{town}的主事仍是{other}。"
  ],
  "event.office_threatened": [
    "{me}的主事之位不稳了，{other}在{town}声望渐起。",
    "{me}听说{town}有人议论该让{other}接手。",
    "{me}看出{other}在{town}的支持者多了，得早作打算。"
  ],
  "event.office_filled": [
    "{me}主事{town}。",
    "{me}做了{town}的主事。",
    "{me}接过了{town}的事务。"
  ],
  "event.delegated": [
    "{me}委托{other}代理{town}事务。",
    "{me}将{town}的事务托给{other}。",
    "{me}请{other}代为照管{town}。"
  ],
  "event.resigned": [
    "{me}辞去了职务。",
    "{me}卸下了职务。",
    "{me}辞了任上的差使。"
  ],
  "event.role_filled": [
    "{me}出任{town}{place}的{role}。",
    "{me}到{town}的{place}当了{role}。",
    "{me}做了{town}{place}的{role}。"
  ],
  "event.institution_founded": [
    "{me}在{town}建起{place}。",
    "{me}在{town}立起了一座{place}。",
    "{me}让{town}有了{place}。"
  ],
  "event.institution_declined": [
    "{town}的{place}日渐衰落。",
    "{town}的{place}一天不如一天。",
    "{town}的{place}显出了败落的样子。"
  ],
  "event.institution_recovered": [
    "{town}的{place}恢复运作。",
    "{town}的{place}重新有了生气。",
    "{town}的{place}又照常开门了。"
  ],
  "event.institution_vacant": [
    "{town}的{place}无人维持，关门了。",
    "{town}的{place}久无人任事，关了门。",
    "{town}的{place}空了太久，只得停办。"
  ],
  "event.institution_unpaid": [
    "{town}的{place}无力支撑，关门了。",
    "{town}的{place}付不起开销，停办了。",
    "{town}的{place}账上空空，关了门。"
  ],
  "event.knowledge_taught": [
    "{me}在{town}学会了{knowledge}。",
    "{me}在{town}学到了{knowledge}。",
    "{me}在{town}把{knowledge}学到了手。"
  ],
  "event.research_started": [
    "{me}在{town}开始研究{knowledge}。",
    "{me}在{town}着手钻研{knowledge}。",
    "{me}在{town}开了头，要弄通{knowledge}。"
  ],
  "event.research_cancelled": [
    "{town}对{knowledge}的研究中止。",
    "{town}停下了对{knowledge}的钻研。",
    "{town}的{knowledge}研究半途搁下了。"
  ],
  "event.knowledge_invented": [
    "{me}在{town}发明了{knowledge}。",
    "{me}在{town}琢磨出了{knowledge}。",
    "{me}在{town}头一个弄成了{knowledge}。"
  ],
  "event.knowledge_rediscovered": [
    "{me}在{town}重新发现了{knowledge}。",
    "{me}在{town}把失传的{knowledge}找了回来。",
    "{me}在{town}让{knowledge}重见天日。"
  ],
  "event.knowledge_archived": [
    "{town}的档案馆抄录了{knowledge}。",
    "{town}的档案馆把{knowledge}录成了册。",
    "{town}将{knowledge}抄进档案馆存着。"
  ],
  "event.knowledge_lost": [
    "{knowledge}失传了。",
    "世上再没有人懂得{knowledge}。",
    "{knowledge}的做法从此无人知晓。"
  ],
  "event.village_founded": [
    "{me}带人在{place}建起新村「{name}」。",
    "{me}领着人在{place}立村，取名「{name}」。",
    "{me}在{place}开出新村「{name}」。"
  ],
  "event.nation_formed": [
    "{town}脱离{from}，{me}建立{name}。",
    "{me}带{town}脱离{from}，另立{name}。",
    "{town}不再属{from}，{me}立国号为{name}。"
  ],
  "event.nation_joined": [
    "{name}归附{to}。",
    "{name}并入{to}麾下。",
    "{name}自此归{to}管辖。"
  ],
  "event.nation_dissolved": [
    "{name}不复存在。",
    "{name}亡了国。",
    "{name}的国号再无人用。"
  ],
  "event.war_declared": [
    "{from}向{to}宣战。",
    "{from}对{to}开了战。",
    "{from}与{to}兵戎相见，先动手的是{from}。"
  ],
  "event.war_campaign": [
    "{winner}在{town}击败{loser}，双方伤亡{toll}。",
    "{town}一战，{winner}胜了{loser}，死伤{toll}。",
    "{winner}与{loser}战于{town}，{winner}胜，折损{toll}。"
  ],
  "event.war_shortage": [
    "{name}军需不足。",
    "{name}的军粮器械接济不上。",
    "{name}的军中缺了给养。"
  ],
  "event.war_ended": [
    "{from}与{to}的战争结束，历时{span}，双方罢兵，死伤{toll}。",
    "{from}与{to}打了{span}后收兵，死伤{toll}。",
    "{from}和{to}停了战，历时{span}，折损{toll}。"
  ],
  "event.war_won": [
    "{from}与{to}的战争结束，历时{span}，{winner}得胜，死伤{toll}。",
    "{from}与{to}战了{span}，胜者{winner}，死伤{toll}。",
    "{from}对{to}一战历时{span}，{winner}胜，折损{toll}。"
  ],
  "event.alliance_formed": [
    "{from}与{to}订下盟约。",
    "{from}和{to}结为同盟。",
    "{from}与{to}约定守望相助。"
  ],
  "event.alliance_broken": [
    "{from}撕毁了与{to}的盟约。",
    "{from}背弃{to}，盟约作废。",
    "{from}与{to}翻了脸，先毁约的是{from}。"
  ],
  "event.alliance_lapsed": [
    "{from}与{to}的盟约到此为止。",
    "{from}和{to}的盟约就此作废。",
    "{from}与{to}不再是盟国。"
  ],
  "event.alliance_aid": [
    "{from}出兵出粮，助{to}守土。",
    "{to}被攻，盟国{from}派来援军。",
    "{from}依约支援{to}。"
  ],
  "event.custom_changed": [
    "{why}，{nation}的规矩变了：{rule}。",
    "{nation}{rule}。缘由是{why}。",
    "{why}，{nation}从此{rule}。"
  ],
  "event.war_passage": [
    "{from}借道{via}，远征{to}。",
    "{via}让开道路，{from}的军队直指{to}。",
    "{from}的远征军穿过{via}，攻向{to}。"
  ],
  "event.settlement_taken": [
    "{town}从{from}归入{to}。",
    "{from}丢了{town}，从此归{to}。",
    "{town}易了主，由{from}转归{to}。"
  ],
  "event.transfer": [
    "{me}把{goods}从{from}调往{to}。",
    "{me}从{from}运了{goods}到{to}。",
    "{me}让人把{from}的{goods}送往{to}。"
  ],
  "event.wish_received": [
    "{me}接下了{other}的遗愿：{wish}。",
    "{me}记下了{other}托付的事：{wish}。"
  ],
  "event.wish_fulfilled": [
    "{me}办成了{other}的遗愿：{wish}。",
    "{me}替{other}了却了心事：{wish}。"
  ],
  "event.wish_lapsed": [
    "{me}没能办成{other}的遗愿：{wish}。此事就此作罢。"
  ],
  "event.branch_founded": [
    "{me}得了族长点头，分出去另立{name}。",
    "{me}带着一房人自立门户，是为{name}。"
  ],
  "event.branch_split": [
    "{me}和族长闹翻，带着一房人走了，另立{name}。",
    "{me}不肯再听宗家的，自立{name}。"
  ],
  "event.branch_joined": [
    "{me}搬去了{name}。",
    "{me}离开宗家，入了{name}。"
  ],
  "event.branch_head": [
    "{me}接过了{name}的家督之位。",
    "{me}从此替{name}作主。"
  ],
  "event.branch_people": [
    "{me}当家的{name}人丁兴旺起来了。",
    "{me}看着{name}添了许多口人。"
  ],
  "event.branch_generations": [
    "{me}当家的{name}三代同堂了。",
    "{me}看着{name}里祖孙三代同在一处。"
  ],
  "event.branch_offer": [
    "{me}听说{clan}族长之位空着，族人请自己回去主持。",
    "{me}收到{clan}带来的话，请自己回宗家做族长。"
  ],
  "event.council_split": [
    "{me}打算带着一房人分出去，话传到了{other}这里。",
    "{me}想另立门户，{other}得给个话。"
  ],
  "event.council_split_leader": [
    "{me}向族长{other}开口，要带一房人分出去。",
    "{me}想另立门户，等族长{other}点头。"
  ],
  "event.council_return": [
    "{me}想收了{name}的名号回宗家，{other}得给个话。",
    "{name}人丁单薄，{me}有意归宗，来问{other}的意思。"
  ],
  "event.council_claim": [
    "族长位子空着，{name}的{me}有意入主{clan}，{other}得表个态。",
    "{me}名声盖过了宗家继承人，带着{name}要做{clan}的族长，{other}也被卷了进来。"
  ],
  "event.council_dissuaded": [
    "{other}好说歹说，{me}打消了分家的念头。",
    "{me}听了{other}的劝，留在宗家。"
  ],
  "event.council_dissuadeFailed": [
    "{other}劝了一场，{me}还是要走。",
    "{me}没听{other}的劝，两人闹得不痛快。"
  ],
  "event.council_dropped": [
    "{other}没有过问，{me}想了些日子，自己打消了分家的念头。",
    "{me}见{other}不接话，分家的事也就搁下了。"
  ],
  "event.council_vouched": [
    "{other}出面作保，还添了盘缠，{me}风风光光地分了出去。",
    "有{other}担保，{me}分家没伤和气。"
  ],
  "event.council_forbidden": [
    "族长{other}不准，{me}只得作罢。",
    "{me}拗不过族长{other}，没有分出去。"
  ],
  "event.council_forbidFailed": [
    "族长{other}不准，{me}偏要走。",
    "{me}没把族长{other}的话放在心上。"
  ],
  "event.council_kept": [
    "{other}劝{me}撑下去，{name}的名号保住了。",
    "{me}听了{other}的话，{name}照旧自立。"
  ],
  "event.council_keepFailed": [
    "{other}留不住{me}，{name}到底要归宗。",
    "{me}心意已决，没听{other}的挽留，{name}归了宗。"
  ],
  "event.council_yielded": [
    "{other}把族长之位让给了{me}。",
    "{other}退了一步，请{me}回宗家做族长。"
  ],
  "event.council_held": [
    "{other}力争到底，{me}没能坐上族长之位。",
    "族人还是站在{other}一边，{me}只得回去。"
  ],
  "event.council_lost": [
    "{other}争了一场，族人还是认了{me}。",
    "{other}没争过{me}。"
  ],
  "event.council_headWins": [
    "族议定了，{name}的{me}入主宗家，{other}的话也在众人耳中。",
    "半年议下来，{name}的{me}坐上了族长之位，{other}也只好认了。"
  ],
  "event.council_heirStays": [
    "族议定了，{name}的{me}空手而回，{other}的话没有白说。",
    "{other}那一句话起了作用，{name}的{me}没能入主宗家。"
  ],
  "event.branch_takeover": [
    "{name}入主宗家，全支归了宗。",
    "{name}的家督做了族长，这一支不再另立。"
  ],
  "event.branch_dissolved": [
    "{name}归宗了。",
    "{name}收了名号，人都回了宗家。"
  ],
  "event.branch_extinct": [
    "{name}没有成年人撑门户，余下的人回了宗家。",
    "{name}断了当家人，并回宗家。"
  ],
  "event.retired": [
    "{me}退隐了。",
    "{me}收手归隐。",
    "{me}放下了手里的事，退了下来。"
  ],
  "event.life_lapsed": [
    "「{title}」还没有结果，{other}已经不在了。",
    "{other}已故，「{title}」这件事没了下文。",
    "没等到「{title}」有个结果，{other}便去世了。"
  ],
  "event.life_late": [
    "迟迟没有拿定主意，最后",
    "犹豫了许久，终于",
    "拖到后来，还是"
  ],
  "event.story_begun": [
    "{me}遇上了一段故事：「{title}」。",
    "{me}的「{title}」从这个月开始。",
    "{me}卷进了一桩事：「{title}」。"
  ],
  "event.story_passed": [
    "{me}接着经历先人没有走完的「{title}」。",
    "{me}接过了前人没走完的「{title}」。",
    "{me}从前人手里续上了「{title}」。"
  ],
  "event.story_lapsed": [
    "{me}迟迟没有动作，「{title}」不了了之。",
    "{me}拖了太久，「{title}」没有了下文。"
  ],
  "event.story_lapsed_dropped": [
    "{me}放下了「{title}」，不再过问。",
    "{me}决定不再理会「{title}」。",
    "{me}把「{title}」搁下了。"
  ],
  "event.story_lapsed_gone": [
    "「{title}」里的人已经不在，{me}也就无从追问了。",
    "{me}再也问不着了，「{title}」里的人已故。",
    "「{title}」中的人去世，{me}只能作罢。"
  ],
  "event.story_lapsed_passed": [
    "「{title}」随着{me}的离开，没有了下文。",
    "「{title}」到{me}这里便断了。",
    "{me}一走，「{title}」无人接续。"
  ],
  "event.bounty": [
    "{me}把见闻报给{town}，领到赏钱 {pay}。",
    "{town}给了{me}赏钱 {pay}。",
    "{me}在{town}领了赏钱 {pay}。"
  ],
  "event.bounty_short": [
    "{town}镇库拮据，只给了{me}赏钱 {pay}。",
    "{me}在{town}领赏，镇库拮据，只拿到 {pay}。",
    "{town}凑来凑去，只给了{me} {pay}赏钱。"
  ],
  "event.bounty_none": [
    "{town}镇库见底，没能给{me}赏钱。",
    "{me}回到{town}，镇库见底，发不出赏钱。",
    "{town}的镇库只够周转，{me}这回没有赏钱。"
  ],
  "event.bounty_nobody": [
    "附近没有镇子，{me}这回没有赏钱。",
    "{me}身在荒远处，没有镇子出赏钱。",
    "这一带没有镇子，{me}的功劳没人付钱。"
  ],
  "event.gear_bought": [
    "{me}添置了{item}。",
    "{me}买下一件{item}。",
    "{me}在镇上挑了{item}。"
  ],
  "event.gear_sold": [
    "{me}把{item}卖回镇上，得了{paid}。",
    "{me}出手了{item}，收回{paid}。",
    "镇上收下{me}的{item}，付了{paid}。"
  ],
  "event.commissioned": [
    "{me}请{other}打一件{item}。",
    "{me}把{item}的活计托给了{other}。",
    "{other}接下了{me}要的{item}。"
  ],
  "event.forge_done": [
    "{me}打好了{item}。",
    "{me}手里的{item}出炉了。",
    "{me}收了最后一锤，{item}成了。"
  ],
  "event.forge_unpaid": [
    "{me}打好了{item}，对方付不出工钱，东西便留下了。",
    "{item}打成了，工钱没有着落，{me}自己收着。",
    "来取{item}的人拿不出工钱，{me}没有交货。"
  ],
  "event.commission_void": [
    "{me}托{other}打的{item}做不成了，料钱退了回来。",
    "{other}没能打完{me}要的{item}，定下的事作罢。",
    "{item}的活计半途搁下，{me}与{other}两清。"
  ],
  "event.order_offered": [
    "{other}上门，想请{me}打一件{item}。",
    "{other}问{me}能不能打一件{item}。",
    "{other}想要{item}，找到了{me}。"
  ],
  "event.masterwork": [
    "{me}打出了名器{work}。",
    "{me}炉前得了一件好东西，名叫{work}。",
    "{me}手下成了{work}，看过的人都不敢随便碰。"
  ],
  "event.gear_given": [
    "{me}把{item}送给{other}。",
    "{me}将{item}交到{other}手中。",
    "{other}收下了{me}送的{item}。"
  ],
  "event.looted": [
    "{me}从{other}身上取走了{loot}。",
    "{me}收走{other}的{loot}。",
    "交手过后，{other}的{loot}落到了{me}手里。"
  ],
  "event.drill_done": [
    "{me}结束了{arm}的操练。",
    "{me}这一段{arm}练完了。",
    "{me}按时练完了{arm}。"
  ],
  "event.summons_attack": [
    "{from}向{to}开战，征召的人找到了{me}。",
    "{from}要打{to}，军令送到{me}门上。",
    "{from}出兵{to}，问{me}去不去。"
  ],
  "event.summons_defend": [
    "{from}打到了{to}，守城的人来叫{me}。",
    "{to}要抵挡{from}，军令送到{me}门上。",
    "{from}来犯，{to}问{me}肯不肯出力。"
  ],
  "event.summons_aid": [
    "盟国{to}挨了{from}的打，本国出援，点到了{me}。",
    "本国要去帮{to}抵挡{from}，征召的人找到了{me}。",
    "援{to}、拒{from}的军粮正在装车，有人来问{me}去不去。"
  ],
  "event.summons_lead": [
    "{from}与{to}交兵，众人问{me}是否亲征。",
    "{from}出兵{to}的事定了，帐下等{me}一句话。",
    "{from}的军队要开往{to}，有人请{me}亲征。"
  ],
  "event.summons_guard": [
    "{from}兵临{to}，众人问{me}是否亲自守城。",
    "{from}打上门来，守{to}的人望着{me}。",
    "{from}来犯{to}，有人请{me}登城督战。"
  ],
  "event.duty_front": [
    "{me}应了军令，收拾兵器随军。",
    "{me}在征召的名册上按了手印。",
    "{me}答应上阵。"
  ],
  "event.duty_hold": [
    "{me}应了军令，上城守备。",
    "{me}领了城头的一段防务。",
    "{me}答应留下守城。"
  ],
  "event.duty_lead": [
    "{me}决定亲征。",
    "{me}披挂停当，要走在军前。",
    "{me}对众人说，这一回自己去。"
  ],
  "event.duty_guard": [
    "{me}决定亲自守城。",
    "{me}搬上城头，与守军同住。",
    "{me}对众人说，城在人在。"
  ],
  "event.return_won": [
    "这一场战役打赢了，{me}带着功劳回来。",
    "{me}随军得胜而归。",
    "战役告捷，{me}的名字被记在功劳簿上。"
  ],
  "event.return_lost": [
    "这一场战役打输了，{me}跟着败军退回。",
    "{me}没能赢下这一场，默默收了兵器。",
    "战役失利，{me}带着伤心事回来。"
  ],
  "event.return_lead_won": [
    "{me}亲征得胜，军中欢声一片。",
    "{me}带着大军打赢了这一场。",
    "这一场由{me}亲自督战，赢得干脆。"
  ],
  "event.return_lead_lost": [
    "{me}亲征失利，下令收兵。",
    "{me}亲自督战，还是输了这一场。",
    "这一场没能赢，{me}带着残部退回。"
  ],
  "event.battle": [
    "{winner}的人在阵前胜了{loser}一场。",
    "两军交手，{loser}退下，{winner}占了上风。",
    "这一阵归了{winner}，{loser}没有顶住。"
  ],
  "event.duty_escort": [
    "{me}护送{from}的老小到了{to}，一路平安。",
    "{from}的一批人跟着{me}，安稳住进了{to}。",
    "{me}把{from}的人带出险地，送进{to}。"
  ],
  "event.duty_escortHurt": [
    "{me}把{from}的人送到了{to}，自己在路上挂了彩。",
    "护送{from}难民时遇了乱兵，{me}带伤把人送进{to}。",
    "{from}的人平安进了{to}，{me}却伤着了。"
  ],
  "event.duty_stay": [
    "{me}留在原处，没有应军令。",
    "这一回，{me}没有去。",
    "{me}守着自己的日子，军令就此过去。"
  ],
  "event.duty_blamed": [
    "{me}身在任上却没有去，街坊有了闲话。",
    "{me}担着职事而不应军令，有人在背后摇头。",
    "{me}没有去，镇上人记下了这一笔。"
  ],
  "event.blood_omen_elder": [
    "{me}听长辈低声说过，家里的血和别人不一样。",
    "{me}见长辈叹气，说自己身上流着祖上的血。",
    "{me}夜里听长辈讲起祖上的事，说那本事是跟着血走的。"
  ],
  "event.blood_omen_sign": [
    "{me}修行时觉出异样：{sign}。",
    "{me}练到一半停了手，{sign}。",
    "{me}近来总遇上怪事，{sign}。"
  ],
  "event.blood_omen_near": [
    "{me}体内两股气息快要拧到一处，{sign}。",
    "{me}觉得只差一层纸，{sign}。",
    "{me}这几日坐立难安，两股气息总往一处撞，{sign}。"
  ],
  "event.blood_awakened": [
    "{me}体内两股气息合而为一，觉醒了{blood}之血继。",
    "{me}的血里沉睡的东西醒了，是{blood}遁。",
    "{me}第一次使出了{blood}的气息，血继觉醒。"
  ],
  "event.blood_revealed": [
    "{me}当众使出{blood}遁，瞒了多年的血继传开了。",
    "{me}在众目睽睽之下露了底，身负{blood}之血继的事藏不住了。",
    "{me}一出手，在场的人都认出了{blood}遁。"
  ],
  "event.blood_lost": [
    "世上最后一个带着{blood}之血继的人也去了，这一脉就此断绝。",
    "{blood}遁再无传人。",
    "从此以后，{blood}之血继只留在编年史里。"
  ],
  "story.age": [
    "{age}岁那年",
    "{age}岁时",
    "到了{age}岁",
    "年纪到了{age}岁"
  ],
  "story.same_year": [
    "同一年",
    "也是那一年",
    "就在这一年"
  ],
  "story.next_year": [
    "第二年",
    "转过年来",
    "隔了一年"
  ],
  "story.later": [
    "又过了{gap}",
    "过了{gap}",
    "一晃{gap}过去"
  ],
  "story.born_here": [
    "{me}于{when}生在{place}{clan}。",
    "{me}在{when}降生于{place}{clan}。",
    "{me}是{when}在{place}出生的{clan}。"
  ],
  "story.born_before": [
    "{me}生在这部编年史动笔之前{clan}。",
    "{me}出生时，这部编年史还没有开笔{clan}。",
    "{me}的出生早过编年史的头一页{clan}。"
  ],
  "story.parents": [
    "父母是{parents}。",
    "生身父母是{parents}。",
    "是{parents}的孩子。"
  ],
  "story.arrival": [
    "{when}，来到{town}定居。",
    "{when}，搬到{town}落脚。",
    "{when}起，在{town}安了家。"
  ],
  "story.bloodline": [
    "身上带着{blood}的血脉。",
    "血里带着{blood}的传承。",
    "承了{blood}一脉。"
  ],
  "story.captor": [
    "{me}俘获了{other}。",
    "{me}把{other}拿了下来。",
    "{me}生擒了{other}。"
  ],
  "story.arrest": [
    "{me}捉住了{other}，押到{town}受审。",
    "{me}拿住{other}，送往{town}听审。",
    "{me}将{other}押进{town}交付审问。"
  ],
  "story.learned": [
    "{me}跟随{other}学完了{skill}。",
    "{me}从{other}那里学成了{skill}。",
    "{me}在{other}门下修完了{skill}。"
  ],
  "story.office": [
    "{me}做了{town}的主事。",
    "{me}当上了{town}的主事。",
    "{me}接掌了{town}的事务。"
  ],
  "story.fight_win": [
    "{me}在{place}与{other}交手，胜了",
    "{me}在{place}对上{other}，占了上风",
    "{me}在{place}击败了{other}"
  ],
  "story.fight_lose": [
    "{me}在{place}与{other}交手，败了",
    "{me}在{place}对上{other}，落了下风",
    "{me}在{place}不敌{other}"
  ],
  "story.fight_draw": [
    "{me}在{place}与{other}交手，未分胜负",
    "{me}在{place}对上{other}，打了个平手",
    "{me}在{place}同{other}相持不下"
  ],
  "story.fight_escaped": [
    "{me}在{place}与{other}交手，有一方脱身而去",
    "{me}在{place}同{other}动手，一方抽身走了",
    "{me}在{place}对上{other}，有一方退走"
  ],
  "story.best_skill": [
    "最拿手的是{skill}。",
    "论本领，{skill}最见功夫。",
    "看家的本事是{skill}。"
  ],
  "story.contracts": [
    "前后完成过{count}合约。",
    "经手办成的合约有{count}。",
    "接下并办完了{count}合约。"
  ],
  "story.children": [
    "有{count}孩子：{names}。",
    "膝下有{count}孩子：{names}。",
    "养了{count}孩子，名叫{names}。"
  ],
  "story.childless": [
    "没有留下子女。",
    "身后没有儿女。",
    "一生无儿无女。"
  ],
  "story.pupils": [
    "教过{count}弟子：{names}。",
    "收过{count}徒弟：{names}。",
    "门下出过{count}弟子：{names}。"
  ],
  "story.nature": [
    "相熟的人说起来，都说此人{traits}。",
    "认识的人都道此人{traits}。",
    "熟人提起，说的是{traits}。"
  ],
  "story.unfinished": [
    "{me}今年{age}岁，故事还没有讲完。",
    "{me}如今{age}岁，往后的事还长。",
    "{me}活到{age}岁，这一页还空着下文。"
  ],
  "story.end_age": [
    "{when}，{me}寿终，享年{age}岁。",
    "{when}，{me}以{age}岁高龄安然离世。",
    "{me}活到{age}岁，于{when}寿终。"
  ],
  "story.end_illness": [
    "{when}，{me}因病去世，享年{age}岁。",
    "{when}，{me}病重不治，享年{age}岁。",
    "{me}没能熬过病，{when}去世，时年{age}岁。"
  ],
  "story.end_combat": [
    "{when}，{me}死于战斗，享年{age}岁。",
    "{when}，{me}战死，时年{age}岁。",
    "{me}于{when}在搏杀中丧命，享年{age}岁。"
  ],
  "story.end_infant": [
    "{when}，{me}{cause}，还不满一岁。",
    "{me}未及周岁，{when}{cause}。",
    "{when}，{me}{cause}，来到世上不足一年。"
  ],
  "story.remembered": [
    "那时，{fame}。",
    "临终之际，{fame}。",
    "身故之时，{fame}。"
  ],
  "story.fame_high": [
    "四方都知道这个名字",
    "名声传遍了四方",
    "远方的人也说得出这个名字"
  ],
  "story.fame_good": [
    "在乡里颇受敬重",
    "邻里提起来都点头",
    "附近的人很是敬重"
  ],
  "story.fame_none": [
    "没有多少人提起这个名字",
    "知道这个名字的人不多",
    "名字只在身边几人口中"
  ],
  "story.fame_bad": [
    "人们提起时多半摇头",
    "乡邻说起来没有好话",
    "人们不大愿意提起"
  ],
  "story.fame_worst": [
    "人们提起时压低了声音",
    "人们连名字也不敢高声说",
    "四下里说起都心有余悸"
  ],
  "story.handed": [
    "往后的故事，由{other}接着讲。",
    "下面该记{other}的事了。",
    "这支笔交给了{other}。"
  ],
  "story.verdict_kage": [
    "{me}坐过影位，村子记得那几年做过的决定。",
    "影位上的年月过去了，后人提起{me}，先说那时定下的事。"
  ],
  "story.verdict_beast": [
    "体内封过尾兽，旁人对{me}多半先怕后敬。",
    "{me}和尾兽同住过一副身体，这种分量没有几个人懂。"
  ],
  "story.verdict_kinjutsu": [
    "{me}碰过不该碰的术，这一笔抹不掉。",
    "禁术的代价，{me}是亲身知道的。"
  ],
  "story.verdict_shadow": [
    "有些事{me}做过，名字却不会写在任何地方。",
    "{me}在暗处走过一程，功过都没有碑。"
  ],
  "story.verdict_rogue": [
    "{me}离开过故乡，回头路总是很长。",
    "背过叛忍的名头，{me}尝过无处可去的滋味。"
  ],
  "story.verdict_healer": [
    "经{me}的手救回来的人，还记着那双手。",
    "病榻前的人提起{me}，声音会放轻一些。"
  ],
  "story.verdict_smith": [
    "{me}留下的器物，比人活得长。",
    "后人握着{me}打出的东西，仍旧觉得称手。"
  ],
  "story.verdict_fighter": [
    "倒在{me}手里的人不少，记仇的人也不少。",
    "{me}是从血里走过来的，刀下的名字并不少。"
  ],
  "story.verdict_war": [
    "{me}上过战场，知道活着回来是什么分量。",
    "大战的年头，{me}没有躲开。"
  ],
  "story.verdict_teacher": [
    "{me}教出来的人，还在用那套教法。",
    "弟子们各奔东西，手上的功夫仍认得出是{me}教的。"
  ],
  "story.verdict_family": [
    "家里的灯还亮着，有人替{me}接着过下去。",
    "{me}走后，孩子们还聚在一处说起旧事。"
  ],
  "story.verdict_quiet": [
    "没有惊动天下的事，{me}把自己的日子一天天过完了。",
    "{me}这一生不算响亮，却也结结实实。"
  ]
};
