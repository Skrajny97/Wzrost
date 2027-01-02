// Worker entry point. Static files from src/client are served by Workers Static
// Assets before this code runs; only /api/* and unknown paths reach the Worker.

import { accountNameHintSeen, confirmAge, deleteAccount, login, logout, me, ratingAsked, register, removeAccountName, setAccountName, setLanguage } from './accounts.js';
import { authorPanel, authorRanks, authorSearch, authorSkillDemo, authorSkills, bugReportImage, resolveBugReport } from './author.js';
import { answerNews, askedNews, authorNews, deleteNews, dismissDraft, editNews, latestNews, listNews, markNews, newsComments, newsEntry, publishNews, seeNews, voteNews } from './news.js';
import { addFaq, authorFaq, deleteFaq, editFaq, hideFaq, listFaq, moveFaq } from './faq.js';
import { BUG_IMAGE, reportBug } from './bugs.js';
import { getOnline, getOnlinePlayers } from './online.js';
import { buyAvatar, cancelAvatar, claimAvatar } from './avatar.js';
import { openBestiaryChest } from './bestiary.js';
import { openEncyclopediaChest, readEncyclopedia } from './encyclopedia.js';
import { decidePointsReset, evolutionTree, takeEvolution, testClassLevel, testEvolutions, undoEvolution } from './evolutions.js';
import { authorGiftCodes, createGiftCode, endGiftCode, moveGiftRewards, redeemGiftCode, returnGiftItems } from './gift-codes.js';
import { getStreak, takeStreak } from './streak.js';
import { answerWinterRefund, buyCampDecoration, buyWinterSet, getWinter, switchCampDecoration, switchWinterLook, takeWinter } from './winter.js';
import { tellFortune } from './andrzejki.js';
import { getWigilia, takeWigilia } from './wigilia.js';
import { getNewYear, getNewYearSky, lightFirework } from './newyear.js';
import { claimAchievement, claimAllAchievements, getAchievements, getAchievementsWaiting, wearTitle } from './achievements.js';
import { discardPotions, drinkPotion, sellPotions, startBrewing } from './brewing.js';
import { buyCollector, buyParts, cancelBuilding, collectProduction, exchangeResources, sellToSpirit, startBuilding, tradeAtFire } from './camp.js';
import { visitCamp } from './camp-visit.js';
import {
  chooseBlessing,
  chooseGreenhouseHerb,
  claimTraining,
  clearGearSet,
  collectGreenhouse,
  saveGearSet,
  startTraining,
  wearGearSet,
} from './fortress.js';
import { decideSilence, sweepRefusals } from './chat-guard.js';
import { acceptChatRules, blockInChat, chatPeople, chatReports, chatSettings, closeChat, deleteChat, editNotice, hiddenInChat, latestChat, markChatSeen, moderateChat, pinChat, readChat, reportChat, sendChat, setChatSettings, setModerator, setVeteran, translateChat, unblockInChat, unmuteInChat, unpinChat } from './chat.js';
// The talks with the author and the votes of „Autorski Wgląd”.
import {
  acceptTalkRules,
  answerTopic,
  closeTopic,
  deletePost,
  editPost,
  hideWriter,
  listTopics,
  moderatePost,
  openTopic,
  readTopic,
  reportPost,
  translatePost,
} from './insight-talks.js';
import { sendPicture, showPicture } from './insight-uploads.js';
import { castVote, deleteVote, editVote, endVote, listVotes, makeVote, readVote } from './insight-votes.js';
import { acceptFriend, claimGifts, friendSuggestions, friendsView, inviteFriend, ranking, removeFriend, sendAllGifts, sendGift } from './community.js';
import { fridaysReady, pickFridayGoods } from './friday-sale.js';
import { acceptDuel, challengeFriend, declineDuel, getDuel } from './friend-duels.js';
import { claimReferral, inviterView, referralView } from './referrals.js';
import { acceptPartyInvite, cancelPartyInvite, declinePartyInvite, getParty, handPartyLead, inviteToParty, kickFromParty, leaveParty, partyHunt } from './parties.js';
import { settlePartyEvents } from './party-events.js';
import { sweepLegacyMaterials } from './legacy-materials.js';
import { enterTower, getTowerChance, getTowerFloors, getTowers } from './towers.js';
import { enterPortal, getPortals, sweepAllPortals, sweepPortal } from './portals.js';
import { chooseLabyrinthBlessing, enterLabyrinth, getLabyrinth, labyrinthMerchant, resetLabyrinthDay, setLabyrinthOrder } from './labyrinth.js';
import { absorbArtifact, absorbBest, bestAbsorbPlan, bestUpgradePlan, breakArtifact, dissolveArtifact, getCore, synthesizeArtifacts, upgradeArtifact, upgradeBest } from './core.js';
import { acceptGuildInvite, cancelGuildInvite, declineGuildInvite, dissolveAbandonedGuilds, foundGuild, getGuild, handGuildLead, inviteToGuild, kickFromGuild, leaveGuild, promoteGuildNovice, setGuildRole } from './guilds.js';
import { attackGuildBeast, claimGuildBeastChest, getGuildBeast } from './guild-beast.js';
import { attackWorldBoss, claimWorldBossChest, getWorldBoss } from './world-boss.js';
import { attackGuildGuardian, claimDenChest, claimGuildExpeditionChest, getGuildExpedition } from './guild-expedition.js';
import { claimGuildTrialChest, dropGuildTrial, getGuildTrials, openGuildTrials, takeGuildTrial } from './guild-trials.js';
import { askGuild, cancelGuildRequest, getGuildRequests, giveToGuildRequest, thankForGuildGift } from './guild-requests.js';
import { acceptApplication, applyToGuild, getGuildCard, getRecruiting, refuseApplication, setApplications, sweepApplications, withdrawApplication } from './guild-applications.js';
import { setGuildCrest } from './guild-crest.js';
import { changeGuildRank, getGuildRanks, giveGuildRank, makeGuildRank, removeGuildRank } from './guild-ranks.js';
import { describeCharacter, describeGuild } from './descriptions.js';
import { readChronicle, trimChronicles } from './guild-chronicle.js';
import { getGuildTodo } from './guild-todo.js';
import { answerForum, closeForumTopic, deleteForumPost, deleteForumTopic, editForumPost, listForum, openForumTopic, pinForumTopic, readForumTopic } from './guild-forum.js';
import { announceRallies, cancelGuildRally, setGuildRally } from './guild-rally.js';
import { getGuildExchange, postGuildOffer, takeGuildOffer, withdrawGuildOffer } from './guild-exchange.js';
import { getGuildChest, getGuildChestPower, putGoodsInGuildChest, putInGuildChest, takeFromGuildChest, takeGoodsFromGuildChest } from './guild-chest.js';
import { putManyInGuildChest, takeManyFromGuildChest } from './guild-chest-many.js';
import { getGuildWar, getGuildWarBattle, getGuildWarMatchBattles, settleWars, testGuildWar } from './guild-wars.js';
import { donateToGuildSeat, getGuildSeat, preferGuildSeat } from './guild-seat.js';
import { getGuildShrine, voteAtShrine } from './guild-shrine.js';
import { claimGuildBet, getGuildBet, settleBets, signGuildBet, voteGuildBet } from './guild-bet.js';
import {
  answerKeeper,
  careForKeeper,
  feedGuildKeeper,
  fightForKeeper,
  getGuildKeeper,
  getKeeperFight,
  getKeeperNight,
  giveForGear,
  letKeeperGo,
  nameGuildKeeper,
  openChestOfKeeper,
  takeLootOfKeeper,
  trainForKeeper,
  settleKeepers,
} from './guild-keeper.js';
import { closeSieges, donateToSiege, getGuildSiege, getSiegeReplay, giveSiegeOrder, setSiegeChampions, setSiegeRepeat, settleSieges } from './guild-siege.js';
import { donateToLaboratory, getGuildLaboratory, preferInLaboratory } from './guild-lab.js';
import { claimFameChest, getGuildFameChest } from './guild-fame-chest.js';
import { getGuildHall } from './guild-hall.js';
import { getGuildHelp, helpGuildAll, helpGuildMember } from './guild-help.js';
import { changePassword, forgotPassword, resetPassword } from './password.js';
import { championOf, guildRanking } from './guild-fame.js';
import { renameGuild } from './guild-name.js';
import { settleRefusedNames } from './refused-names.js';
import { authorGuilds, authorNames, giveName, orderNames, withdrawName } from './author-names.js';
import { getGuildHeroes } from './guild-heroes.js';
import { getGuildLands } from './guild-lands.js';
import { buyFromGuildStall, getGuildStall } from './guild-stall.js';
import { buyRiftGood, claimHonor, claimInvasion, getInvasionFight, getInvasions, getTarget, invade, setRift, settleInvasions } from './invasions.js';
import { answerGuest, buildRoom, buyLook, cancelBuild, chooseLook, getHouse, getTrophies, hangTrophies, searchAttic, settleHouses, takeGift, takePoints } from './house.js';
import { countVisit, getCommon, likeHouse, signBook, tearEntry, visitHouse } from './house-visits.js';
import { attackConquest, challengeConquest, claimConquestChest, getConquest, settleConquest } from './conquest.js';
import { changeVote, claimMapChest, getFiveTrip, getGuildMap, leaveSeat, settleMaps, sitDown } from './guild-map.js';
import { answerAsking, askTeam, dismissFromTeam, foundTeam, getTeamChance, getTeamTrips, leaveTeam, sendTeam, withdrawAsking } from './guild-teams.js';
import { getGuildRanking } from './guild-members.js';
import { getGuildMember } from './guild-card.js';
import { claimFame, getFame } from './fame.js';
import { cancelOrders, chooseAutoScrap, craftMaterials, moveOrder, salvageItem, salvageItems, sellMaterials, skipCrafting } from './crafting.js';
import { buyCosmetic, buySpace, choosePets, setNameColor, wearCosmetic } from './cosmetics.js';
import { checkDiscordLink, discordInteraction, linkDiscord, runDiscordDraws, unlinkDiscord } from './discord.js';
import { answerAdult, parlourOpen, readParlour, turnParlour } from './parlour.js';
import { fromIosApp, iosApp, runOnPlatform } from './platform.js';
import { appStoreMaintenance, authorPaymentAction, authorPayments, cancelOrder, confirmApplePurchase, confirmPlayPurchase, getPayments, orderPoints, paymentNotice, paymentNoticeAddress, paymentReturn, playMaintenance, webMaintenance, withdrawPurchase } from './payments.js';
import { authorInsight, claimPass, confirmPass, endGift, getPass, giveInsight, insightMaintenance, orderPass, passDoor, resumePass, stopPass, testPass, wearPassThing, withdrawPass } from './insight-pass.js';
import { changeEmail, confirmEmail, requestLink } from './email.js';
import {
  autoPoints,
  givePointsAnew,
  setAutoPoints,
  previewPoints,
  characterProfile,
  chooseCharacter,
  createCharacter,
  deleteCharacter,
  getCharacter,
  getRealDamage,
  listCharacters,
  nameNoticeSeen,
  weekNoticeSeen,
  renameCharacter,
  resetPoints,
  setSimpleMode,
  setAppearance,
  setSkin,
  spendPoints,
} from './characters.js';
import { publicContent } from './content.js';
import { gladeSince } from './fresh-start.js';
import { levelsReady } from './slower-levels.js';
import { googleCallback, googleConfigured, startGoogle } from './google.js';
import { appGoogle, appSignInOn, forgetSignIns } from './app-sign-in.js';
import { endAppleLinks, signInApple } from './apple.js';
import { apnsOn, subscribeApns, unsubscribeApns } from './apns.js';
import { ApiError, errorResponse, json } from './http.js';
import { behindDoor } from './behind-door.js';
import { tellGuests } from './insight-guests.js';
import { compareSums } from './money-together.js';
import { DOOR, serverNamed, throughDoor, withoutServer } from './door.js';
import { chooseServer, listServers } from './servers.js';
import { conquestOn, englishOn, guildBetOn, guildWarsOn, houseOn, ownPace, readFeatures, registrationOpen, serverPace, settlementOn, siegesOn, thisServer } from './features.js';
import { language, pageDictionary, requestLanguage, runInLanguage, t } from './i18n.js';
import { getMarketScreen } from './market-pages.js';
import { bidOnOffer, buyFromResident, buyGoods, buyOffer, cancelOffer, collectParcels, getMarket, getMarketAverages, getMarketLog, getOfferPower, listOffer, relistParcel, settleMarket } from './market.js';
import { cancelHunt, claimHunt, eatDish, huntNewsView, huntOptions, huntYieldView, quickHunt, startHunt } from './hunts.js';
import { startCultivation } from './cultivation.js';
import { claimOrb } from './orbs.js';
import { claimWorkOrb } from './profession-orbs.js';
import { bestGearPlan, discardItem, equipBest, equipItem, previewItem, sellItem, sellItems, unequipItem, upgradeItem } from './inventory.js';
import { markFavorite } from './favorites.js';
import { discardHerbs, sellHerbs, startGathering } from './professions.js';
import { discardMinerals, sellMinerals, startMining } from './mining.js';
import { discardPantry, sellPantry, startFishing } from './fishing.js';
import { startFarming } from './farming.js';
import { startCooking } from './cooking.js';
import { startMinigame } from './minigame.js';
import { advanceWorks } from './work-orders.js';
import { buyPlaces, collectWorks, removeOrders, resumeQueue, returnPlaces } from './work-queue.js';
import { jewelSettingPower, startJewelcraft, transmuteGemsNow } from './jewelcraft.js';
import { pushKey, sendNotifications, subscribePush, testPush, unsubscribePush } from './push.js';
import { claimAllQuests, claimQuest, openChest, rerollQuests } from './quests.js';
import { getReport, listReports } from './reports.js';
import { learnSkill, raiseSkill } from './skills.js';
import { getChest, getChestStock, getGoodsCard, markInChest, putGoldInChest, putGoodsInChest, putInChest, putManyInChest, takeFromChest, takeGoldFromChest, takeGoodsFromChest, takeManyFromChest } from './chest.js';
import {
  backFromTest,
  chooseTestEvent,
  eventTests,
  orbSoon,
  repeatAccountChestTour,
  repeatBrotherhoodsTour,
  repeatInvasionsTour,
  repeatCommunityTour,
  repeatCornerstoneTour,
  repeatCraftingTour,
  repeatEvolutionTour,
  repeatFaintTour,
  repeatWinterTour,
  repeatNewYearTour,
  repeatFortressTour,
  repeatGuildTour,
  repeatHardHuntTour,
  repeatPartyTour,
  repeatTowersTour,
  repeatMiningTour,
  repeatPortalsTour,
  repeatLabyrinthTour,
  repeatProfessionsTour,
  repeatQuickHuntsTour,
  repeatSettlementTour,
  repeatSkillsTour,
  skipBuilding,
  skipTime,
  testIntroduction,
  tryJudge,
  tutorialTests,
} from './testing.js';
import { buyScrolls, levelAtForge, levelNumbers, raiseAtForge } from './forge.js';
import { levelOffers } from './hermit-level.js';
import { buyTicket, drawLotteries, getCasino, getPrizePower, spinCasinoBandit, spinCasinoWheel, takeForShoes } from './casino.js';
import { buyPack, getCards, getDecks, nameDeck, openFoundPack, playCardTurn, quickCards, redrawCards, saveDeck, startMatch, surrenderCards, takeStarter, useDeck } from './cards.js';
import { answerDuel, challengeDuel, duelOffer, duelRedrawReserve, duelTurn, readDuel, surrenderDuelMatch, withdrawDuel, withoutDuel } from './card-duel.js';
import { enterTrialHall } from './trial-hall.js';
import { arenaFight, claimArenaReward, getArena, getArenaDefence, rerollArenaRivals } from './pvp-arena.js';
import { claimCardArenaReward, getCardArena, playCardArenaTurn, quickCardArena, redrawCardArena, rerollCardArena, startCardArenaMatch, surrenderCardArena } from './card-arena.js';
import { claimTeamArenaReward, getTeamArena, getTeamArenaDefence, rerollTeamArena, teamArenaFight } from './team-arena.js';
import { ascendAtEnchantress } from './ascension.js';
import { aimPlace, answerAsk, arriveAtPlace, brewAtPlace, buildPlace, careAtPlace, chooseAtPlace, chooseHutWay, cureAtPlace, feedPlace, gatherPlace, getOak, getPlace, giveAtPlace, hearAtPlace, keepAtOak, loadWagon, sendOnRoad, sendPerson, settleTrouble, skipAtPlace, supperAtPlace, takeAtOak, takeStart, talkAtPlace, teachAtPlace, tryAtPlace, welcomeAtPlace } from './brotherhood-place.js';
import { getHuntingGround, huntOnHuntingGround } from './brotherhoods.js';
import { buyFromHerbalist, buyMug, chooseReforged, claimStandingGifts, claimStandingReward, talkWithAll, talkWithCompanion, companionBestPlan, deliverSettlementOrder, dismissCompanion, equipCompanion, equipCompanionBest, getSettlement, hermitService, hireCompanion, imbueAtEnchantress, redrawCandidates, reforgeAtEnchantress, rejectSettlementOrder, swapSettlementOrder, rerollSettlementOrder, sellToHerbalist, setCompanionStay, settlementTests, takeCompanionGift, testSettlement, previewCompanionItem, recallCompanion, unequipCompanion, upgradeCompanionItem } from './settlement.js';
import { claimWanted, dropWanted, chooseWantedPlace, rerollWanted, takeWanted } from './wanted.js';
import { buyFromTanner, sellToTanner, stitchAtTanner } from './tannery.js';
import { sellFood } from './tavern-food.js';
import { claimResidentPresent, giveToResident } from './resident-gifts.js';
import { skipWithTimePoints } from './time.js';
import { takeAtOsadaOak } from './settlement-oak.js';
import { buyMount } from './stable.js';
import { getStoredPower, salvageStored, sellStored, setDestination, takeStored } from './storage.js';
import { answerTrade, blockTrades, cancelTrade, confirmTrade, proposeTrade, readTrade, setOffer, setTradeSettings, tradeSettings } from './trades.js';
import { replayTutorial, seeTutorial, setTutorialSettings } from './tutorial.js';
import { countPlayMinute } from './play-time.js';
import { exchangeParts, startCrafting } from './workshop.js';

// Each route by its method and address, with what answers it, and one of a
// part of the game that may be off with its switch: off, there is no such
// address.
const routes = [
  ['GET', '/api/health', health],
  ['POST', '/api/auth/register', register],
  ['POST', '/api/auth/login', login],
  ['POST', '/api/auth/logout', logout],
  ['GET', '/api/auth/google/start', startGoogle],
  ['GET', '/api/auth/google/callback', googleCallback],
  ['POST', '/api/auth/app/google', appGoogle],
  ['POST', '/api/auth/apple', signInApple],
  ['GET', '/api/auth/confirm', confirmEmail],
  ['POST', '/api/auth/email', requestLink],
  ['POST', '/api/auth/email/change', changeEmail],
  // Zmień hasło, Nie pamiętam hasła and the link's new password (838 A).
  ['POST', '/api/auth/password', changePassword],
  ['POST', '/api/auth/forgot', forgotPassword],
  ['POST', '/api/auth/reset', resetPassword],
  ['GET', '/api/me', me],
  ['DELETE', '/api/me', deleteAccount],
  ['POST', '/api/me/age', confirmAge],
  ['POST', '/api/me/adult', answerAdult],
  // The account's language, PL or EN, where English is on (i18n.js).
  ['POST', '/api/me/language', setLanguage],
  // The game's servers to choose from (servers.js), where SERVERS opens them.
  ['GET', '/api/servers', listServers],
  ['POST', '/api/me/server', chooseServer],
  ['POST', '/api/account/name', setAccountName],
  ['DELETE', '/api/account/name', removeAccountName],
  // A guild's new name in place of one the game does not allow (guild-name.js).
  ['POST', '/api/guild/name', renameGuild],
  ['POST', '/api/account/name/hint', accountNameHintSeen],
  ['POST', '/api/account/rating', ratingAsked],
  // The English of the page's own texts, for a page in English (i18n.js).
  ['GET', '/api/strings', strings],
  ['GET', '/api/author', authorPanel],
  ['GET', '/api/author/search', authorSearch],
  // „Każ zmienić nazwę” and the names that wait (author-names.js).
  ['GET', '/api/author/names', authorNames],
  ['GET', '/api/author/guilds', authorGuilds],
  ['GET', '/api/author/gift-codes', authorGiftCodes],
  ['POST', '/api/author/gift-codes', createGiftCode],
  ['POST', '/api/author/gift-codes/end', endGiftCode],
  ['POST', '/api/author/bugs/resolve', resolveBugReport],
  ['GET', '/api/author/ios-parlour', readParlour],
  ['POST', '/api/author/ios-parlour', turnParlour],
  ['POST', '/api/author/names', orderNames],
  ['POST', '/api/author/names/give', giveName],
  ['POST', '/api/author/names/withdraw', withdrawName],
  // A report's screenshot, for the author's panel (?id= the report).
  ['GET', '/api/author/bugs/image', bugReportImage],
  ['POST', '/api/bug-reports', reportBug],
  ['GET', '/api/author/skills', authorSkills],
  ['GET', '/api/author/news', authorNews],
  // The sales of Punkty Systemu for the bookkeeping (payments.js), where PAYMENTS is on.
  ['GET', '/api/author/payments', authorPayments],
  // The author's hand on a purchase that waits for it: a refund asked again
  // or marked done, a purchase restored, points taken back after a refund
  // in the gateway's panel, a second payment given back (payments.js).
  ['POST', '/api/author/payments/action', authorPaymentAction],
  // „Autorski Wgląd” (insight-pass.js), where INSIGHT is on: who has it, and
  // some days of it given by the author.
  ['GET', '/api/author/insight', authorInsight],
  ['POST', '/api/author/insight', giveInsight],
  ['POST', '/api/author/insight/end', endGift],
  ['POST', '/api/author/news', publishNews],
  ['POST', '/api/author/news/edit', editNews],
  ['POST', '/api/author/news/delete', deleteNews],
  ['POST', '/api/author/news/dismiss', dismissDraft],
  ['POST', '/api/author/news/big', markNews],
  ['POST', '/api/author/news/answer', answerNews],
  ['GET', '/api/author/news/comments', newsComments],
  ['GET', '/api/news', listNews],
  ['GET', '/api/news/latest', latestNews],
  ['GET', '/api/news/entry', newsEntry],
  ['POST', '/api/news/vote', voteNews],
  ['POST', '/api/news/asked', askedNews],
  // The comments under a bigger change are messages of the chat (chat.js), at
  // addresses of their own: on another server of the game the chat's are its
  // own chat's, and these lead here by the door (door.js).
  ['GET', '/api/news/talk', readChat],
  ['POST', '/api/news/talk', sendChat],
  ['POST', '/api/news/talk/rules', acceptChatRules],
  ['POST', '/api/news/talk/delete', deleteChat],
  ['POST', '/api/news/talk/report', reportChat],
  ['POST', '/api/news/talk/block', blockInChat],
  ['GET', '/api/news/talk/hidden', hiddenInChat],
  ['POST', '/api/news/talk/hidden', unblockInChat],
  ['POST', '/api/news/talk/translate', translateChat],
  ['POST', '/api/news/talk/moderate', moderateChat],
  // The FAQ, and the author's hand on it (faq.js).
  ['GET', '/api/faq', listFaq],
  ['GET', '/api/author/faq', authorFaq],
  ['POST', '/api/author/faq', addFaq],
  ['POST', '/api/author/faq/edit', editFaq],
  ['POST', '/api/author/faq/move', moveFaq],
  ['POST', '/api/author/faq/hide', hideFaq],
  ['POST', '/api/author/faq/delete', deleteFaq],
  ['GET', '/api/online', getOnline],
  ['GET', '/api/online/players', getOnlinePlayers],
  ['POST', '/api/news/seen', seeNews],
  ['GET', '/api/author/skills/:id', authorSkillDemo],
  ['POST', '/api/author/chat/unmute', unmuteInChat],
  ['POST', '/api/author/chat/moderator', setModerator],
  ['POST', '/api/author/chat/veteran', setVeteran],
  ['GET', '/api/author/chat/ranks', authorRanks],
  ['GET', '/api/content', ({ request, env }) => json(publicContent(), 200, contentKept(request, env))],
  ['GET', '/api/character', getCharacter],
  // „Średnio w walce” of the Statystyki (real-damage.js in the engine).
  ['GET', '/api/character/real-damage', getRealDamage],
  ['GET', '/api/profile/:name', characterProfile],
  ['POST', '/api/character', createCharacter],
  ['POST', '/api/character/name', renameCharacter],
  ['POST', '/api/character/name/seen', nameNoticeSeen],
  ['POST', '/api/character/week/seen', weekNoticeSeen],
  ['DELETE', '/api/character', deleteCharacter],
  ['GET', '/api/characters', listCharacters],
  ['POST', '/api/characters/choose', chooseCharacter],
  ['GET', '/api/chest', getChest],
  ['GET', '/api/chest/stock', getChestStock],
  // What a thing kept in stacks gives, for the windows that move it.
  ['GET', '/api/goods/card', getGoodsCard],
  ['POST', '/api/chest/put', putInChest],
  ['POST', '/api/chest/take', takeFromChest],
  // Its goods, any number of them (843): potions, herbs, materials,
  // minerals and the camp's resources.
  ['POST', '/api/chest/goods/put', putGoodsInChest],
  ['POST', '/api/chest/goods/take', takeGoodsFromChest],
  // The account's gold in it (19.11.2026): one number for the account.
  ['POST', '/api/chest/gold/put', putGoldInChest],
  ['POST', '/api/chest/gold/take', takeGoldFromChest],
  // "Wyjmij wszystko" and "Wyjmij zaznaczone" (27.11.2026): many things at once,
  // and "Włóż wszystko" and "Włóż zaznaczone" (12.12.2026) the other way.
  ['POST', '/api/chest/take-many', takeManyFromChest],
  ['POST', '/api/chest/favorite', markInChest],
  ['POST', '/api/chest/put-many', putManyInChest],
  ['POST', '/api/character/points', spendPoints],
  ['POST', '/api/character/points/auto', autoPoints],
  ['POST', '/api/character/points/preview', previewPoints],
  // Every point given anew, once, and „Rozdawaj punkty automatycznie”
  // (stat-points.js), where STATS_BY_HAND is on.
  ['POST', '/api/character/points/anew', givePointsAnew],
  ['POST', '/api/character/points/auto-always', setAutoPoints],
  ['POST', '/api/character/points/reset', resetPoints],
  ['POST', '/api/character/simple', setSimpleMode],
  ['POST', '/api/character/appearance', setAppearance],
  ['POST', '/api/character/skin', setSkin],
  ['POST', '/api/skills/learn', learnSkill],
  ['POST', '/api/skills/raise', raiseSkill],
  ['POST', '/api/evolution', takeEvolution],
  ['GET', '/api/evolution/test', testEvolutions],
  ['GET', '/api/evolution/tree', evolutionTree],
  ['POST', '/api/evolution/undo', undoEvolution],
  ['POST', '/api/evolution/test-level', testClassLevel],
  ['POST', '/api/evolution/points', decidePointsReset],
  ['POST', '/api/gift-code', redeemGiftCode],
  // The reward for days in a row (streak.js, 1029).
  ['GET', '/api/streak', getStreak],
  ['POST', '/api/streak', takeStreak],
  // Szczodre Gody, the calendar of 1–24 December (winter.js, 1044).
  ['GET', '/api/winter', getWinter],
  ['POST', '/api/winter', takeWinter],
  ['POST', '/api/winter/buy', buyWinterSet],
  // What of the winter set was bought before its last window gave it (3441 A).
  ['POST', '/api/winter/refund', answerWinterRefund],
  // „Zimowy wygląd” in the Ustawienia, earned by all the calendar's windows.
  ['POST', '/api/winter/look', switchWinterLook],
  ['POST', '/api/andrzejki', tellFortune],
  // Wigilia, Mikołaj's gift from 24 December 16:00 to 25 December 3:00
  // (wigilia.js).
  ['GET', '/api/wigilia', getWigilia],
  ['POST', '/api/wigilia', takeWigilia],
  // Niebo życzeń, the fireworks of 31 December and 1 January (newyear.js).
  ['GET', '/api/newyear', getNewYear],
  ['GET', '/api/newyear/sky', getNewYearSky],
  ['POST', '/api/newyear', lightFirework],
  // The achievements and their titles (achievements.js, 1036); their
  // rewards claimed by hand and how many wait, for the dot (3.12.2026).
  ['GET', '/api/achievements', getAchievements],
  ['GET', '/api/achievements/waiting', getAchievementsWaiting],
  ['POST', '/api/achievements/claim', claimAchievement],
  ['POST', '/api/achievements/claim-all', claimAllAchievements],
  ['POST', '/api/achievements/title', wearTitle],
  // The Sklep Systemu (cosmetics.js).
  ['POST', '/api/cosmetics/buy', buyCosmetic],
  ['POST', '/api/cosmetics/space', buySpace],
  ['POST', '/api/cosmetics/wear', wearCosmetic],
  ['POST', '/api/cosmetics/pets', choosePets],
  ['POST', '/api/cosmetics/name-color', setNameColor],
  // Punkty Systemu bought for money (payments.js), only where PAYMENTS names
  // a gateway; the gateway's own news comes to /notify/<its name>.
  ['GET', '/api/payments', getPayments],
  ['POST', '/api/payments/order', orderPoints],
  ['POST', '/api/payments/withdraw', withdrawPurchase],
  // A purchase the app made in Google Play, and an order left there unpaid
  // (867 A; payments.js).
  ['POST', '/api/payments/play', confirmPlayPurchase],
  ['POST', '/api/payments/app-store', confirmApplePurchase],
  ['POST', '/api/payments/cancel', cancelOrder],
  ['POST', '/api/payments/notify/:provider', paymentNotice],
  ['GET', '/api/payments/notify/:provider', paymentNoticeAddress],
  // Where the gateway sends the player back after paying: the shop's page of
  // the points, which waits for the gateway's news.
  ['GET', '/api/payments/return', paymentReturn],
  // „Autorski Wgląd”, bought and once bought (insight-pass.js), only where
  // INSIGHT is on; its payments go through the gateways above.
  ['GET', '/api/insight/door', passDoor],
  ['GET', '/api/insight/pass', getPass],
  ['POST', '/api/insight/order', orderPass],
  ['POST', '/api/insight/play', confirmPass],
  ['POST', '/api/insight/claim', claimPass],
  ['POST', '/api/insight/wear', wearPassThing],
  ['POST', '/api/insight/stop', stopPass],
  ['POST', '/api/insight/resume', resumePass],
  ['POST', '/api/insight/withdraw', withdrawPass],
  // The page before the purchase, once bought and after the end, on the test
  // version, which sells nothing (insight-pass.js, testPass).
  ['POST', '/api/test/insight', testPass],
  // The draw on the game's Discord server (discord.js): the clicks of its
  // button, sent and signed by Discord, and the link of a Discord account
  // to the account signed in, by the bot's link, and its undoing.
  ['POST', '/api/discord/interactions', discordInteraction],
  ['POST', '/api/discord/link/check', checkDiscordLink],
  ['POST', '/api/discord/link', linkDiscord],
  ['DELETE', '/api/discord/link', unlinkDiscord],
  ['POST', '/api/items/:id/equip', equipItem],
  ['POST', '/api/items/:id/unequip', unequipItem],
  ['POST', '/api/items/:id/discard', discardItem],
  // The star of a favourite item (favorites.js).
  ['POST', '/api/items/:id/favorite', markFavorite],
  ['GET', '/api/items/:id/preview', previewItem],
  ['POST', '/api/items/:id/upgrade', upgradeItem],
  ['GET', '/api/items/best', bestGearPlan],
  ['POST', '/api/items/best', equipBest],
  ['POST', '/api/items/sell', sellItems],
  ['POST', '/api/items/:id/sell', sellItem],
  ['POST', '/api/items/salvage', salvageItems],
  ['POST', '/api/items/:id/salvage', salvageItem],
  ['POST', '/api/craft/materials', craftMaterials],
  ['POST', '/api/craft/cancel', cancelOrders],
  ['POST', '/api/craft/move', moveOrder],
  ['POST', '/api/craft/auto', chooseAutoScrap],
  ['POST', '/api/materials/sell', sellMaterials],
  ['POST', '/api/quests/claim', claimQuest],
  ['POST', '/api/quests/claim-all', claimAllQuests],
  ['POST', '/api/quests/chest', openChest],
  ['POST', '/api/quests/reroll', rerollQuests],
  ['POST', '/api/bestiary/chest', openBestiaryChest],
  ['GET', '/api/encyclopedia', readEncyclopedia],
  ['POST', '/api/encyclopedia/chest', openEncyclopediaChest],
  ['GET', '/api/hunts/options', huntOptions],
  // „Co przyniesie wyprawa” (1578): the average yield of a length.
  ['GET', '/api/hunts/yield', huntYieldView],
  ['GET', '/api/hunts/news', huntNewsView],
  ['POST', '/api/hunts', startHunt],
  ['POST', '/api/hunts/cancel', cancelHunt],
  ['POST', '/api/hunts/claim', claimHunt],
  ['POST', '/api/hunts/quick', quickHunt],
  // Najazdy (invasions.js), only where INVASIONS is on.
  ['GET', '/api/invasions', getInvasions],
  ['GET', '/api/invasions/targets/:id', getTarget],
  ['POST', '/api/invasions/gate', setRift],
  ['POST', '/api/invasions/attack', invade],
  ['POST', '/api/invasions/claim', claimInvasion],
  ['POST', '/api/invasions/buy', buyRiftGood],
  ['POST', '/api/invasions/honor', claimHonor],
  ['GET', '/api/invasions/fights/:id', getInvasionFight],
  // A Kultywacja (cultivation.js, 1230 A): claimed and called back as an
  // exploration, through /api/hunts/claim and /api/hunts/cancel.
  ['POST', '/api/cultivation', startCultivation],
  // A Kulka Systemu caught over the exploration's scene (orbs.js).
  ['POST', '/api/hunts/orb', claimOrb],
  // A Kulka Profesji caught over a work's scene (profession-orbs.js).
  ['POST', '/api/professions/orb', claimWorkOrb],
  ['POST', '/api/professions/gather', startGathering],
  ['POST', '/api/herbs/sell', sellHerbs],
  ['POST', '/api/herbs/discard', discardHerbs],
  ['POST', '/api/professions/brew', startBrewing],
  ['POST', '/api/professions/craft', startCrafting],
  ['POST', '/api/professions/exchange', exchangeParts],
  // The Przechowalnia of the Warsztat and the Szlifiernia (842, storage.js).
  ['GET', '/api/professions/storage/power', getStoredPower],
  ['POST', '/api/professions/storage/take', takeStored],
  ['POST', '/api/professions/storage/sell', sellStored],
  ['POST', '/api/professions/storage/salvage', salvageStored],
  // Where what they make goes: here or into the bag (30.11.2026).
  ['POST', '/api/professions/storage/destination', setDestination],
  ['POST', '/api/professions/mine', startMining],
  ['POST', '/api/professions/fish', startFishing],
  ['POST', '/api/professions/farm', startFarming],
  ['POST', '/api/professions/cook', startCooking],
  ['POST', '/api/minigame', startMinigame],
  // The queues of orders (work-queue.js, 3197).
  ['POST', '/api/professions/queue/remove', removeOrders],
  ['POST', '/api/professions/queue/resume', resumeQueue],
  ['POST', '/api/professions/queue/collect', collectWorks],
  ['POST', '/api/professions/queue/places', buyPlaces],
  ['POST', '/api/professions/queue/places/return', returnPlaces],
  ['POST', '/api/professions/jewel', startJewelcraft],
  ['GET', '/api/professions/jewel/power', jewelSettingPower],
  ['POST', '/api/professions/transmute', transmuteGemsNow],
  ['POST', '/api/minerals/sell', sellMinerals],
  ['POST', '/api/minerals/discard', discardMinerals],
  ['POST', '/api/pantry/sell', sellPantry],
  ['POST', '/api/pantry/discard', discardPantry],
  // A dish eaten from the Spiżarnia, its meal at work at once (hunts.js).
  ['POST', '/api/pantry/eat', eatDish],
  ['POST', '/api/avatar/buy', buyAvatar],
  ['POST', '/api/avatar/claim', claimAvatar],
  ['POST', '/api/avatar/cancel', cancelAvatar],
  ['POST', '/api/potions/sell', sellPotions],
  ['POST', '/api/potions/discard', discardPotions],
  ['POST', '/api/potions/drink', drinkPotion],
  ['POST', '/api/camp/build', startBuilding],
  ['POST', '/api/camp/cancel', cancelBuilding],
  ['POST', '/api/camp/collect', collectProduction],
  ['POST', '/api/camp/trade', tradeAtFire],
  ['POST', '/api/camp/buy', buyParts],
  ['POST', '/api/camp/exchange', exchangeResources],
  // The Duch budowniczego at the Kamień węgielny Warowni (camp.js).
  ['POST', '/api/camp/sell', sellToSpirit],
  // The Zbieracz Systemu by the Skrzynia Konta (camp.js).
  ['POST', '/api/camp/collector', buyCollector],
  // The Chata, a house of one's own in the Obóz (house.js), and what others
  // see of it and leave in it (house-visits.js).
  ['GET', '/api/house', getHouse, houseOn],
  ['POST', '/api/house/build', buildRoom, houseOn],
  ['POST', '/api/house/cancel', cancelBuild, houseOn],
  ['POST', '/api/house/look', chooseLook, houseOn],
  ['POST', '/api/house/look/buy', buyLook, houseOn],
  ['GET', '/api/house/trophies', getTrophies, houseOn],
  ['POST', '/api/house/wall', hangTrophies, houseOn],
  ['POST', '/api/house/guest', answerGuest, houseOn],
  ['POST', '/api/house/points', takePoints, houseOn],
  ['POST', '/api/house/attic', searchAttic, houseOn],
  ['POST', '/api/house/gift', takeGift, houseOn],
  ['GET', '/api/house/common', getCommon, houseOn],
  ['GET', '/api/house/visit/:name', visitHouse, houseOn],
  ['GET', '/api/house/camp/:name', visitCamp, houseOn],
  ['POST', '/api/house/visit', countVisit, houseOn],
  ['POST', '/api/house/like', likeHouse, houseOn],
  ['POST', '/api/house/book', signBook, houseOn],
  ['POST', '/api/house/book/delete', tearEntry, houseOn],
  // „Ozdoby Obozu”: a decoration owned turned on or off (winter.js).
  ['POST', '/api/camp/decorations', switchCampDecoration],
  ['POST', '/api/camp/decorations/buy', buyCampDecoration],
  ['POST', '/api/fortress/training', startTraining],
  ['POST', '/api/fortress/training/claim', claimTraining],
  ['POST', '/api/fortress/blessing', chooseBlessing],
  ['POST', '/api/fortress/greenhouse', chooseGreenhouseHerb],
  ['POST', '/api/fortress/greenhouse/collect', collectGreenhouse],
  ['POST', '/api/fortress/sets', saveGearSet],
  ['POST', '/api/fortress/sets/wear', wearGearSet],
  ['POST', '/api/fortress/sets/clear', clearGearSet],
  ['GET', '/api/settlement', getSettlement],
  ['POST', '/api/settlement/deliver', deliverSettlementOrder],
  ['POST', '/api/settlement/brotherhoods/reward', claimStandingReward],
  ['POST', '/api/settlement/brotherhoods/gifts', claimStandingGifts],
  ['POST', '/api/settlement/oak', takeAtOsadaOak],
  ['GET', '/api/brotherhoods/place', getPlace],
  ['POST', '/api/brotherhoods/place/gather', gatherPlace],
  ['POST', '/api/brotherhoods/place/feed', feedPlace],
  ['POST', '/api/brotherhoods/place/send', sendPerson],
  ['POST', '/api/brotherhoods/place/build', buildPlace],
  ['POST', '/api/brotherhoods/place/skip', skipAtPlace],
  ['POST', '/api/brotherhoods/place/arrive', arriveAtPlace],
  ['POST', '/api/brotherhoods/place/start', takeStart],
  ['POST', '/api/brotherhoods/place/aim', aimPlace],
  ['POST', '/api/brotherhoods/place/wagon', loadWagon],
  ['POST', '/api/brotherhoods/place/supper', supperAtPlace],
  ['POST', '/api/brotherhoods/place/brew', brewAtPlace],
  ['POST', '/api/brotherhoods/place/trouble', settleTrouble],
  ['POST', '/api/brotherhoods/place/ask', answerAsk],
  ['POST', '/api/brotherhoods/place/talk', talkAtPlace],
  ['POST', '/api/brotherhoods/place/gift', giveAtPlace],
  ['POST', '/api/brotherhoods/place/medicine', cureAtPlace],
  ['POST', '/api/brotherhoods/place/scene', chooseAtPlace],
  ['POST', '/api/brotherhoods/place/welcome', welcomeAtPlace],
  ['POST', '/api/brotherhoods/place/road', sendOnRoad],
  ['POST', '/api/brotherhoods/place/way', chooseHutWay],
  ['POST', '/api/brotherhoods/place/teach', teachAtPlace],
  ['POST', '/api/brotherhoods/place/tale', hearAtPlace],
  ['POST', '/api/brotherhoods/place/care', careAtPlace],
  ['GET', '/api/brotherhoods/place/oak', getOak],
  ['POST', '/api/brotherhoods/place/leaf', takeAtOak],
  ['POST', '/api/brotherhoods/place/feast', keepAtOak],
  ['GET', '/api/brotherhoods/hunting-ground', getHuntingGround],
  ['POST', '/api/brotherhoods/hunting-ground', huntOnHuntingGround],
  ['POST', '/api/settlement/reject', rejectSettlementOrder],
  ['POST', '/api/settlement/reroll', rerollSettlementOrder],
  ['POST', '/api/settlement/swap', swapSettlementOrder],
  ['POST', '/api/settlement/reforge', reforgeAtEnchantress],
  ['POST', '/api/settlement/reforge/choose', chooseReforged],
  ['POST', '/api/settlement/hermit', hermitService],
  ['GET', '/api/settlement/hermit/level', levelOffers],
  ['POST', '/api/settlement/tavern', buyMug],
  ['POST', '/api/settlement/tavern/sell', sellFood],
  ['POST', '/api/settlement/wanted', takeWanted],
  ['POST', '/api/settlement/wanted/drop', dropWanted],
  ['POST', '/api/settlement/wanted/claim', claimWanted],
  ['POST', '/api/settlement/wanted/reroll', rerollWanted],
  ['POST', '/api/settlement/wanted/place', chooseWantedPlace],
  ['POST', '/api/settlement/hire', hireCompanion],
  ['POST', '/api/settlement/redraw', redrawCandidates],
  ['POST', '/api/settlement/stable', buyMount],
  ['GET', '/api/market', getMarket],
  // The Targowisko's screens, each for itself (market-pages.js).
  ['GET', '/api/market/screen', getMarketScreen],
  // The Targowisko's Rejestr (market.js).
  ['GET', '/api/market/log', getMarketLog],
  // The average price of a piece of each good over the last days (market.js).
  ['GET', '/api/market/averages', getMarketAverages],
  ['GET', '/api/market/power', getOfferPower],
  ['POST', '/api/market/list', listOffer],
  ['POST', '/api/market/bid', bidOnOffer],
  ['POST', '/api/market/buy', buyOffer],
  // Pieces of a good from several sellers at once (market.js).
  ['POST', '/api/market/buy-goods', buyGoods],
  ['POST', '/api/market/cancel', cancelOffer],
  ['POST', '/api/market/collect', collectParcels],
  ['POST', '/api/market/relist', relistParcel],
  ['POST', '/api/market/resident', buyFromResident],
  ['POST', '/api/settlement/dismiss', dismissCompanion],
  ['POST', '/api/settlement/recall', recallCompanion],
  ['POST', '/api/settlement/gift', takeCompanionGift],
  ['POST', '/api/settlement/equip', equipCompanion],
  ['POST', '/api/settlement/unequip', unequipCompanion],
  ['GET', '/api/settlement/best', companionBestPlan],
  ['POST', '/api/settlement/best', equipCompanionBest],
  ['POST', '/api/settlement/companion-upgrade', upgradeCompanionItem],
  ['POST', '/api/settlement/companion-stay', setCompanionStay],
  ['GET', '/api/settlement/companion-preview', previewCompanionItem],
  ['POST', '/api/settlement/herbalist', sellToHerbalist],
  ['POST', '/api/settlement/herbalist/buy', buyFromHerbalist],
  ['POST', '/api/settlement/tannery', sellToTanner],
  ['POST', '/api/settlement/tannery/buy', buyFromTanner],
  ['POST', '/api/settlement/tannery/stitch', stitchAtTanner],
  ['POST', '/api/settlement/residents/gift', giveToResident],
  ['POST', '/api/settlement/residents/present', claimResidentPresent],
  ['POST', '/api/settlement/talk', talkWithCompanion],
  ['POST', '/api/settlement/talk-all', talkWithAll],
  ['POST', '/api/settlement/imbue', imbueAtEnchantress],
  ['POST', '/api/settlement/stars', ascendAtEnchantress],
  ['POST', '/api/settlement/forge/scrolls', buyScrolls],
  ['POST', '/api/settlement/forge/raise', raiseAtForge],
  ['POST', '/api/settlement/forge/level', levelAtForge],
  ['GET', '/api/settlement/forge/level', levelNumbers],
  // The Salon Gier: the Loteria, the Koło Fortuny and the Jednoręki bandyta
  // (casino.js).
  ['GET', '/api/settlement/casino', getCasino],
  ['POST', '/api/settlement/trial-hall', enterTrialHall],
  // The Arena: fights with other players' characters (pvp-arena.js, 762 A).
  ['GET', '/api/settlement/arena', getArena],
  ['POST', '/api/settlement/arena/fight', arenaFight],
  // Other rivals ("Losuj innych", 874) and a defence's playback (875).
  ['POST', '/api/settlement/arena/reroll', rerollArenaRivals],
  ['GET', '/api/settlement/arena/defences/:id', getArenaDefence],
  ['POST', '/api/settlement/arena/claim', claimArenaReward],
  // The Arena drużynowa: the character with its companions against another
  // player's team (team-arena.js, #233), where TEAM_ARENA is on.
  ['GET', '/api/settlement/arena/teams', getTeamArena],
  ['POST', '/api/settlement/arena/teams/fight', teamArenaFight],
  ['POST', '/api/settlement/arena/teams/reroll', rerollTeamArena],
  ['GET', '/api/settlement/arena/teams/defences/:id', getTeamArenaDefence],
  ['POST', '/api/settlement/arena/teams/claim', claimTeamArenaReward],
  // The Arena's Karty: matches of Talia Systemu with other players' decks
  // (card-arena.js, 900 A), where both the Arena and the cards are on.
  ['GET', '/api/cards/arena', getCardArena],
  // While a live card match runs (901 B), no Arena match starts either.
  ['POST', '/api/cards/arena/match', withoutDuel(startCardArenaMatch)],
  ['POST', '/api/cards/arena/turn', playCardArenaTurn],
  // The reserve drawn anew, once a match before the first turn (19.11.2026).
  ['POST', '/api/cards/arena/redraw', redrawCardArena],
  ['POST', '/api/cards/arena/surrender', surrenderCardArena],
  ['POST', '/api/cards/arena/quick', quickCardArena],
  ['POST', '/api/cards/arena/reroll', rerollCardArena],
  ['POST', '/api/cards/arena/claim', claimCardArenaReward],
  ['POST', '/api/settlement/casino/ticket', buyTicket],
  ['POST', '/api/settlement/casino/spin', spinCasinoWheel],
  ['POST', '/api/settlement/casino/shoes', takeForShoes],
  ['GET', '/api/settlement/casino/power', getPrizePower],
  ['POST', '/api/settlement/casino/bandit', spinCasinoBandit],
  // Talia Systemu, the Salon Gier's card game (cards.js; 871–877), where
  // CARDS is on.
  ['GET', '/api/cards', getCards],
  ['POST', '/api/cards/starter', takeStarter],
  ['POST', '/api/cards/deck', saveDeck],
  // The saved decks (938): one played from now on, with a tap.
  ['GET', '/api/cards/decks', getDecks],
  ['POST', '/api/cards/decks/use', useDeck],
  // Their names (939).
  ['POST', '/api/cards/decks/name', nameDeck],
  // Szczęsny's match waits while a live one runs (card-duel.js).
  ['POST', '/api/cards/match', withoutDuel(startMatch)],
  ['POST', '/api/cards/turn', playCardTurn],
  // The reserve drawn anew, once a match before the first turn (19.11.2026).
  ['POST', '/api/cards/redraw', redrawCards],
  ['POST', '/api/cards/surrender', surrenderCards],
  ['POST', '/api/cards/quick', quickCards],
  ['POST', '/api/cards/pack', buyPack],
  ['POST', '/api/cards/pack/open', openFoundPack],
  // Live matches with other players (card-duel.js; 901 B).
  ['GET', '/api/cards/duel', readDuel],
  ['GET', '/api/cards/duel/offer', duelOffer],
  ['POST', '/api/cards/duel/challenge', challengeDuel],
  ['POST', '/api/cards/duel/answer', answerDuel],
  ['POST', '/api/cards/duel/withdraw', withdrawDuel],
  ['POST', '/api/cards/duel/turn', duelTurn],
  ['POST', '/api/cards/duel/redraw', duelRedrawReserve],
  ['POST', '/api/cards/duel/surrender', surrenderDuelMatch],
  ['GET', '/api/test/settlement', settlementTests],
  ['POST', '/api/test/settlement', testSettlement],
  ['GET', '/api/chat', readChat],
  ['GET', '/api/chat/latest', latestChat],
  // Whom "@" suggests in the chat's line (mentions.js).
  ['GET', '/api/chat/people', chatPeople],
  // The Ustawienia czatu: "@wszyscy" on or off (#355).
  ['GET', '/api/chat/settings', chatSettings],
  ['GET', '/api/ranking', ranking],
  ['GET', '/api/trade', readTrade],
  ['GET', '/api/trade/settings', tradeSettings],
  ['POST', '/api/trade/propose', proposeTrade],
  ['POST', '/api/trade/answer', answerTrade],
  ['POST', '/api/trade/offer', setOffer],
  ['POST', '/api/trade/confirm', confirmTrade],
  ['POST', '/api/trade/cancel', cancelTrade],
  ['POST', '/api/trade/settings', setTradeSettings],
  ['POST', '/api/trade/block', blockTrades],
  ['GET', '/api/friends', friendsView],
  ['GET', '/api/friends/suggestions', friendSuggestions],
  ['GET', '/api/referral', inviterView],
  ['GET', '/api/referrals', referralView],
  ['POST', '/api/referrals/claim', claimReferral],
  ['POST', '/api/friends/invite', inviteFriend],
  ['POST', '/api/friends/accept', acceptFriend],
  ['POST', '/api/friends/remove', removeFriend],
  ['POST', '/api/friends/gift', sendGift],
  ['POST', '/api/friends/gift-all', sendAllGifts],
  ['POST', '/api/friends/claim', claimGifts],
  ['POST', '/api/friends/duel', challengeFriend],
  ['POST', '/api/friends/duel/accept', acceptDuel],
  ['POST', '/api/friends/duel/decline', declineDuel],
  ['GET', '/api/friends/duels/:id', getDuel],
  ['GET', '/api/party', getParty],
  ['POST', '/api/party/invite', inviteToParty],
  ['POST', '/api/party/accept', acceptPartyInvite],
  ['POST', '/api/party/decline', declinePartyInvite],
  ['POST', '/api/party/cancel', cancelPartyInvite],
  ['POST', '/api/party/leave', leaveParty],
  ['POST', '/api/party/kick', kickFromParty],
  ['POST', '/api/party/lead', handPartyLead],
  ['POST', '/api/party/hunt', partyHunt],
  ['GET', '/api/towers', getTowers],
  // The floors of the Wieże by number, for their board (towers.js).
  ['GET', '/api/towers/floors', getTowerFloors],
  // The chance to win the next floor with those who would go in (towers.js).
  ['GET', '/api/towers/chance', getTowerChance],
  ['GET', '/api/portals', getPortals],
  ['GET', '/api/guild', getGuild],
  ['POST', '/api/guild/found', foundGuild],
  ['POST', '/api/guild/invite', inviteToGuild],
  ['POST', '/api/guild/accept', acceptGuildInvite],
  ['POST', '/api/guild/decline', declineGuildInvite],
  ['POST', '/api/guild/cancel', cancelGuildInvite],
  ['POST', '/api/guild/leave', leaveGuild],
  // Applying to a guild (guild-applications.js).
  ['GET', '/api/guild/recruiting', getRecruiting],
  ['GET', '/api/guild/card', getGuildCard],
  ['POST', '/api/guild/apply', applyToGuild],
  ['POST', '/api/guild/withdraw', withdrawApplication],
  ['POST', '/api/guild/applications/accept', acceptApplication],
  ['POST', '/api/guild/applications/refuse', refuseApplication],
  ['POST', '/api/guild/applications/settings', setApplications],
  ['POST', '/api/guild/kick', kickFromGuild],
  ['POST', '/api/guild/role', setGuildRole],
  ['POST', '/api/guild/promote', promoteGuildNovice],
  ['POST', '/api/guild/lead', handGuildLead],
  // The ranks of a guild, its own and those every guild has (guild-ranks.js), where
  // GUILD_PEOPLE is on.
  ['GET', '/api/guild/ranks', getGuildRanks],
  ['POST', '/api/guild/ranks', makeGuildRank],
  ['POST', '/api/guild/ranks/change', changeGuildRank],
  ['POST', '/api/guild/ranks/remove', removeGuildRank],
  ['POST', '/api/guild/ranks/give', giveGuildRank],
  ['POST', '/api/guild/crest', setGuildCrest],
  // Its description under it, and a character's on its card (descriptions.js).
  ['POST', '/api/guild/description', describeGuild],
  ['POST', '/api/character/description', describeCharacter],
  // The Ranking członków of the Gildia tab (guild-members.js, 897 A).
  ['GET', '/api/guild/ranking', getGuildRanking],
  // The card of a member, where GUILD_PEOPLE is on (guild-card.js).
  ['GET', '/api/guild/member', getGuildMember],
  // The Siedziba Gildii (guild-seat.js, 616 A).
  ['GET', '/api/guild/seat', getGuildSeat],
  ['POST', '/api/guild/seat/donate', donateToGuildSeat],
  ['POST', '/api/guild/seat/prefer', preferGuildSeat],
  // The Kącina in the Siedziba (guild-shrine.js, 1201 A).
  ['GET', '/api/guild/shrine', getGuildShrine],
  ['POST', '/api/guild/shrine/vote', voteAtShrine],
  // And the guild's weekly bet with the Czart there (guild-bet.js).
  ['GET', '/api/guild/bet', getGuildBet, guildBetOn],
  ['POST', '/api/guild/bet/sign', signGuildBet, guildBetOn],
  ['POST', '/api/guild/bet/vote', voteGuildBet, guildBetOn],
  ['POST', '/api/guild/bet/claim', claimGuildBet, guildBetOn],
  // The Gildia as a board, where GUILD_BOARD is on (1348 A): the
  // Laboratorium Gildii (guild-lab.js, 1349 A, 1390), the Oblężenie Grodu
  // (guild-siege.js, 1376–1414) and the Skrzynia Sławy (guild-fame-chest.js,
  // 1385 A).
  ['GET', '/api/guild/laboratory', getGuildLaboratory],
  ['POST', '/api/guild/laboratory/donate', donateToLaboratory],
  ['POST', '/api/guild/laboratory/prefer', preferInLaboratory],
  // The Opiekun Grodu (guild-keeper.js), where GUILD_KEEPER is on.
  ['GET', '/api/guild/keeper', getGuildKeeper],
  ['POST', '/api/guild/keeper/care', careForKeeper],
  ['POST', '/api/guild/keeper/feed', feedGuildKeeper],
  ['POST', '/api/guild/keeper/train', trainForKeeper],
  ['POST', '/api/guild/keeper/gear', giveForGear],
  ['POST', '/api/guild/keeper/event', answerKeeper],
  ['POST', '/api/guild/keeper/name', nameGuildKeeper],
  ['POST', '/api/guild/keeper/duel', fightForKeeper],
  ['GET', '/api/guild/keeper/fight', getKeeperFight],
  ['POST', '/api/guild/keeper/chest', openChestOfKeeper],
  ['GET', '/api/guild/keeper/night', getKeeperNight],
  ['POST', '/api/guild/keeper/loot', takeLootOfKeeper],
  ['POST', '/api/guild/keeper/next', letKeeperGo],
  ['GET', '/api/guild/siege', getGuildSiege],
  ['POST', '/api/guild/siege/order', giveSiegeOrder],
  ['POST', '/api/guild/siege/repeat', setSiegeRepeat],
  ['POST', '/api/guild/siege/donate', donateToSiege],
  ['POST', '/api/guild/siege/champions', setSiegeChampions],
  ['GET', '/api/guild/siege/replay', getSiegeReplay],
  ['GET', '/api/guild/fame-chest', getGuildFameChest],
  ['POST', '/api/guild/fame-chest/claim', claimFameChest],
  // The Sala Narad's first page (guild-hall.js).
  ['GET', '/api/guild/hall', getGuildHall],
  // Pomoc przy budowach i przy pracy on the Gildia tab (guild-help.js, 1196 A and B).
  ['GET', '/api/guild/help', getGuildHelp],
  ['POST', '/api/guild/help', helpGuildMember],
  ['POST', '/api/guild/help/all', helpGuildAll],
  // The Wyprawa Gildii (guild-expedition.js, 621 A).
  ['GET', '/api/guild/expedition', getGuildExpedition],
  ['POST', '/api/guild/expedition/attack', attackGuildGuardian],
  ['POST', '/api/guild/expedition/claim', claimGuildExpeditionChest],
  // The Bestia Gildii (guild-beast.js).
  ['GET', '/api/guild/beast', getGuildBeast],
  ['POST', '/api/guild/beast/attack', attackGuildBeast],
  ['POST', '/api/guild/beast/claim', claimGuildBeastChest],
  ['POST', '/api/guild/den/claim', claimDenChest],
  ['GET', '/api/guild/map', getGuildMap],
  ['GET', '/api/guild/map/trip', getFiveTrip],
  ['POST', '/api/guild/map/seat', sitDown],
  ['POST', '/api/guild/map/vote', changeVote],
  ['POST', '/api/guild/map/leave', leaveSeat],
  ['POST', '/api/guild/map/claim', claimMapChest],
  // Its teams with roles and a leader (guild-teams.js, GUILD_TEAMS): the page,
  // the votes, the chests and the fights above are theirs too.
  ['POST', '/api/guild/team/found', foundTeam],
  ['POST', '/api/guild/team/ask', askTeam],
  ['POST', '/api/guild/team/withdraw', withdrawAsking],
  ['POST', '/api/guild/team/answer', answerAsking],
  ['POST', '/api/guild/team/dismiss', dismissFromTeam],
  ['POST', '/api/guild/team/leave', leaveTeam],
  ['POST', '/api/guild/team/go', sendTeam],
  ['GET', '/api/guild/team/chance', getTeamChance],
  ['GET', '/api/guild/team/trips', getTeamTrips],
  // The World Bosses (world-boss.js; 1222–1226 A).
  ['GET', '/api/world-boss', getWorldBoss],
  ['POST', '/api/world-boss/attack', attackWorldBoss],
  ['POST', '/api/world-boss/claim', claimWorldBossChest],
  // The Róg zbiórki (guild-rally.js, 1199 A).
  ['POST', '/api/guild/rally', setGuildRally],
  ['POST', '/api/guild/rally/cancel', cancelGuildRally],
  // The Próby Gildii (guild-trials.js, 345 A) and the Prośby Gildii (guild-requests.js, 346 A).
  ['GET', '/api/guild/todo', getGuildTodo],
  ['GET', '/api/guild/trials', getGuildTrials],
  ['POST', '/api/guild/trials/take', takeGuildTrial],
  ['POST', '/api/guild/trials/drop', dropGuildTrial],
  ['POST', '/api/guild/trials/claim', claimGuildTrialChest],
  ['GET', '/api/guild/requests', getGuildRequests],
  ['POST', '/api/guild/requests', askGuild],
  ['POST', '/api/guild/requests/cancel', cancelGuildRequest],
  ['POST', '/api/guild/requests/give', giveToGuildRequest],
  ['POST', '/api/guild/requests/thank', thankForGuildGift],
  // The Wymiana in the Gildia (guild-exchange.js).
  ['GET', '/api/guild/exchange', getGuildExchange],
  ['POST', '/api/guild/exchange', postGuildOffer],
  ['POST', '/api/guild/exchange/take', takeGuildOffer],
  ['POST', '/api/guild/exchange/withdraw', withdrawGuildOffer],
  // The System's lines about the guild, the Kronika (guild-chronicle.js).
  ['GET', '/api/guild/chronicle', readChronicle],
  // The Forum of the guild, where GUILD_FORUM is on (guild-forum.js; 3757-1…4). A
  // post there is reported, translated and moderated, and its writer hidden, by the
  // chat's own addresses.
  ['GET', '/api/guild/forum', listForum],
  ['GET', '/api/guild/forum/topic', readForumTopic],
  ['POST', '/api/guild/forum/topics', openForumTopic],
  ['POST', '/api/guild/forum/topics/pin', pinForumTopic],
  ['POST', '/api/guild/forum/topics/close', closeForumTopic],
  ['POST', '/api/guild/forum/topics/delete', deleteForumTopic],
  ['POST', '/api/guild/forum/posts', answerForum],
  ['POST', '/api/guild/forum/posts/edit', editForumPost],
  ['POST', '/api/guild/forum/posts/delete', deleteForumPost],
  // The Skrzynia Gildii (guild-chest.js).
  ['GET', '/api/guild/chest', getGuildChest],
  ['GET', '/api/guild/chest/power', getGuildChestPower],
  ['POST', '/api/guild/chest/put', putInGuildChest],
  ['POST', '/api/guild/chest/put-goods', putGoodsInGuildChest],
  ['POST', '/api/guild/chest/take', takeFromGuildChest],
  ['POST', '/api/guild/chest/take-goods', takeGoodsFromGuildChest],
  ['POST', '/api/guild/chest/take-many', takeManyFromGuildChest],
  ['POST', '/api/guild/chest/put-many', putManyInGuildChest],
  // The Bohaterowie tygodnia (guild-heroes.js, 1198 A), the Krainy pod
  // sztandarem (guild-lands.js, 1200 A) and the Kram Gildii with its Znaki
  // (guild-stall.js, 1202 A).
  ['GET', '/api/guild/heroes', getGuildHeroes],
  ['GET', '/api/guild/lands', getGuildLands],
  ['GET', '/api/guild/stall', getGuildStall],
  // Podbój, the Ziemie Niczyje (conquest.js, 1415–1436), where CONQUEST is
  // on; "not found" elsewhere: the map, an attack on a guardian, a duel
  // with a defender's echo, a chest of a hold opened.
  ['GET', '/api/guild/conquest', getConquest],
  ['POST', '/api/guild/conquest/attack', attackConquest],
  ['POST', '/api/guild/conquest/challenge', challengeConquest],
  ['POST', '/api/guild/conquest/claim', claimConquestChest],
  ['POST', '/api/guild/stall/buy', buyFromGuildStall],
  // The guild wars (guild-wars.js, 792–800), where GUILD_WARS is on.
  ['GET', '/api/guild/war', getGuildWar],
  ['GET', '/api/guild/war/battles/:id', getGuildWarBattle],
  ['GET', '/api/guild/war/matches/:id/battles', getGuildWarMatchBattles],
  ['POST', '/api/test/guild-war', testGuildWar],
  // The guilds' ranking by their Sława (guild-fame.js, 381 A).
  ['GET', '/api/ranking/guilds', guildRanking],
  // The characters' Punkty Sławy, the Sława tab of the Społeczność (fame.js, 760 A).
  ['GET', '/api/fame', getFame],
  ['POST', '/api/fame/claim', claimFame],
  ['POST', '/api/towers/enter', enterTower],
  ['POST', '/api/portals/enter', enterPortal],
  ['POST', '/api/portals/sweep', sweepPortal],
  ['POST', '/api/portals/sweep-all', sweepAllPortals],
  // The Labirynt Systemu and the Rdzeń (labyrinth.js, core.js; 850–866),
  // where LABYRINTH is on.
  ['GET', '/api/labyrinth', getLabyrinth],
  ['POST', '/api/labyrinth/room', enterLabyrinth],
  ['POST', '/api/labyrinth/blessing', chooseLabyrinthBlessing],
  ['POST', '/api/labyrinth/merchant', labyrinthMerchant],
  ['POST', '/api/labyrinth/reset', resetLabyrinthDay],
  ['POST', '/api/labyrinth/order', setLabyrinthOrder],
  ['GET', '/api/core', getCore],
  ['POST', '/api/core/absorb', absorbArtifact],
  ['POST', '/api/core/upgrade', upgradeArtifact],
  ['POST', '/api/core/dissolve', dissolveArtifact],
  ['POST', '/api/core/break', breakArtifact],
  ['POST', '/api/core/synthesize', synthesizeArtifacts],
  ['GET', '/api/core/best-absorb', bestAbsorbPlan],
  ['POST', '/api/core/best-absorb', absorbBest],
  ['GET', '/api/core/best-upgrade', bestUpgradePlan],
  ['POST', '/api/core/best-upgrade', upgradeBest],
  ['POST', '/api/chat', sendChat],
  ['POST', '/api/chat/rules', acceptChatRules],
  ['POST', '/api/chat/settings', setChatSettings],
  ['POST', '/api/chat/seen', markChatSeen],
  ['POST', '/api/chat/close', closeChat],
  // "A→ Przetłumacz" (714 A, translate.js).
  ['POST', '/api/chat/translate', translateChat],
  ['POST', '/api/chat/report', reportChat],
  ['POST', '/api/chat/block', blockInChat],
  ['POST', '/api/chat/unblock', unblockInChat],
  // One's own message taken down (1.12.2026), and one's own announcement on
  // the guild's board changed (24.12.2026).
  ['POST', '/api/chat/delete', deleteChat],
  ['POST', '/api/chat/edit', editNotice],
  // The pinned message over the Gildia tab (1.12.2026).
  ['POST', '/api/chat/pin', pinChat],
  ['POST', '/api/chat/unpin', unpinChat],
  ['GET', '/api/chat/reports', chatReports],
  ['POST', '/api/chat/moderate', moderateChat],
  // A silence the automat set (chat-guard.js).
  ['POST', '/api/chat/silence', decideSilence],
  // The talks with the author (insight-talks.js) and the votes before a new
  // module (insight-votes.js), only where INSIGHT is on and for those who have
  // or had „Autorski Wgląd”; the moderation of the posts is the chat's.
  ['GET', '/api/insight/talks', listTopics],
  ['GET', '/api/insight/topic', readTopic],
  ['POST', '/api/insight/topics', openTopic],
  ['POST', '/api/insight/topics/close', closeTopic],
  ['POST', '/api/insight/posts', answerTopic],
  ['POST', '/api/insight/posts/edit', editPost],
  ['POST', '/api/insight/posts/delete', deletePost],
  ['POST', '/api/insight/posts/report', reportPost],
  ['POST', '/api/insight/posts/hide', hideWriter],
  ['POST', '/api/insight/posts/translate', translatePost],
  ['POST', '/api/insight/posts/moderate', moderatePost],
  ['POST', '/api/insight/rules', acceptTalkRules],
  ['GET', '/api/insight/votes', listVotes],
  ['GET', '/api/insight/vote', readVote],
  ['POST', '/api/insight/vote', castVote],
  // The author's own: a vote made, corrected, ended and taken away, and the
  // pictures from his phone (insight-pictures.js), which every reader sees.
  ['GET', '/api/insight/picture', showPicture],
  ['POST', '/api/insight/pictures', sendPicture],
  ['POST', '/api/insight/votes', makeVote],
  ['POST', '/api/insight/votes/edit', editVote],
  ['POST', '/api/insight/votes/end', endVote],
  ['POST', '/api/insight/votes/delete', deleteVote],
  ['GET', '/api/reports', listReports],
  ['GET', '/api/reports/:id', getReport],
  ['POST', '/api/time/skip', skipWithTimePoints],
  // A minute with the game on the screen (993 A).
  ['POST', '/api/play', countPlayMinute],
  ['POST', '/api/tutorial', seeTutorial],
  ['POST', '/api/tutorial/settings', setTutorialSettings],
  ['POST', '/api/tutorial/replay', replayTutorial],
  ['GET', '/api/push/key', pushKey],
  ['POST', '/api/push/subscribe', subscribePush],
  ['POST', '/api/push/apns', subscribeApns],
  ['POST', '/api/push/apns/remove', unsubscribeApns],
  ['POST', '/api/push/unsubscribe', unsubscribePush],
  ['POST', '/api/push/test', testPush],
  ['POST', '/api/test/skip-time', skipTime],
  ['POST', '/api/test/orb', orbSoon],
  ['POST', '/api/test/skip-build', skipBuilding],
  ['POST', '/api/test/skip-craft', skipCrafting],
  ['POST', '/api/test/skip-glade', tryAtPlace],
  ['POST', '/api/test/skills-tour', repeatSkillsTour],
  ['POST', '/api/test/professions-tour', repeatProfessionsTour],
  ['POST', '/api/test/quick-hunts-tour', repeatQuickHuntsTour],
  ['POST', '/api/test/community-tour', repeatCommunityTour],
  ['POST', '/api/test/crafting-tour', repeatCraftingTour],
  ['POST', '/api/test/settlement-tour', repeatSettlementTour],
  ['POST', '/api/test/evolution-tour', repeatEvolutionTour],
  ['POST', '/api/test/towers-tour', repeatTowersTour],
  ['POST', '/api/test/mining-tour', repeatMiningTour],
  ['POST', '/api/test/portals-tour', repeatPortalsTour],
  ['POST', '/api/test/labyrinth-tour', repeatLabyrinthTour],
  ['POST', '/api/test/guild-tour', repeatGuildTour],
  ['POST', '/api/test/fortress-tour', repeatFortressTour],
  ['POST', '/api/test/cornerstone-tour', repeatCornerstoneTour],
  ['POST', '/api/test/party-tour', repeatPartyTour],
  ['POST', '/api/test/hard-hunt-tour', repeatHardHuntTour],
  ['POST', '/api/test/account-chest-tour', repeatAccountChestTour],
  ['POST', '/api/test/invasions-tour', repeatInvasionsTour],
  ['POST', '/api/test/brotherhoods-tour', repeatBrotherhoodsTour],
  ['POST', '/api/test/faint-tour', repeatFaintTour],
  ['POST', '/api/test/winter-tour', repeatWinterTour],
  ['POST', '/api/test/newyear-tour', repeatNewYearTour],
  ['GET', '/api/test/tutorials', tutorialTests],
  ['GET', '/api/test/events', eventTests],
  // What the chat's AI says of a text, by its own model or another (chat-judge.js).
  ['POST', '/api/test/judge', tryJudge],
  ['POST', '/api/test/events', chooseTestEvent],
  ['POST', '/api/test/introduction', testIntroduction],
  ['POST', '/api/test/back', backFromTest],
].map(([method, pattern, handler, on = () => true]) => ({ method, parts: pattern.split('/'), handler, on }));

// Returns the :params of a matching pattern, or null. A parameter that is
// not a valid escape ("%E0%A4%A") matches nothing, so the address is not
// found (the code review: it was a server error).
function match(parts, path) {
  const segments = path.split('/');
  if (segments.length !== parts.length) return null;
  const params = {};
  for (let i = 0; i < parts.length; i++) {
    if (parts[i].startsWith(':')) {
      try {
        params[parts[i].slice(1)] = decodeURIComponent(segments[i]);
      } catch {
        return null;
      }
    } else if (parts[i] !== segments[i]) return null;
  }
  return params;
}

export default {
  async fetch(request, env, ctx) {
    readFeatures(env);
    const url = new URL(request.url);
    // Everything the request does, in its language (i18n.js) and for the
    // iPhone app where it comes from it (platform.js), with the Salon
    // Gier's games as the author left them there (parlour.js).
    const ios = fromIosApp(request);
    return runOnPlatform({ ios, parlour: !ios || (await parlourOpen(env)) }, () =>
      runInLanguage(requestLanguage(request), () => {
        if (!url.pathname.startsWith('/api/')) {
          return new Response(t('Nie znaleziono strony.'), {
            status: 404,
            headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
          });
        }
        return answer(request, env, url, ctx);
      }),
    );
  },

  // The cron trigger (wrangler.jsonc), every minute: the phone notifications
  // that came due (push.js), and the names the game does not allow, looked
  // at every hour (refused-names.js). The scheduled
  // minute is the clock here, so each run takes the time since the one
  // before. Each job runs even when one before it fails (the code review:
  // a failed rename stopped the Targowisko and the notifications). The
  // Loteria of the Salon Gier draws each day gone by once, so at Polish
  // midnight (casino.js).
  async scheduled(controller, env) {
    readFeatures(env);
    await gladeSince(env.DB, controller.scheduledTime);
    const jobs = [
      () => settleRefusedNames(env, controller.scheduledTime),
      // The Targowisko's offers that ended (market.js), where the Osada is.
      () => settlementOn() && settleMarket(env.DB, controller.scheduledTime),
      () => settlementOn() && drawLotteries(env.DB, controller.scheduledTime),
      // The five goods of the Sklep Systemu cheaper on the Friday that comes,
      // picked late on the Thursday (friday-sale.js).
      () => pickFridayGoods(env.DB, controller.scheduledTime),
      // The queues of orders in the Profesje whose work ended with nobody in
      // the game (work-orders.js), before the notices of what ended.
      () => advanceWorks(env.DB, controller.scheduledTime),
      // The last fights of the explorations that ended, with whoever invaded
      // them or with an echo (invasions.js), before the notices of them, where
      // INVASIONS is on.
      () => settleInvasions(env.DB, controller.scheduledTime),
      // The houses whose room was finished or whose trophies have grown, for
      // the Ranking by their Wystrój (house.js), where HOUSE is on.
      () => settleHouses(env.DB, controller.scheduledTime),
      () => sendNotifications(env, controller.scheduledTime),
      // A code's rewards moved by the author's word (gift-codes.js).
      () => moveGiftRewards(env, controller.scheduledTime),
      // An item given back by the author's word (gift-codes.js).
      () => returnGiftItems(env, controller.scheduledTime),
      // The guilds' boards of the Próby Gildii drawn as the week starts and
      // their trials of the day opened for every member (guild-trials.js).
      () => openGuildTrials(env.DB, controller.scheduledTime),
      // The guilds' rallies started: the line of each in its guild's
      // Kronika (guild-rally.js, 1199 A; the phones hear it from
      // sendNotifications).
      () => announceRallies(env.DB, controller.scheduledTime),
      // The applications to the guilds past their time (guild-applications.js).
      () => sweepApplications(env.DB, controller.scheduledTime),
      // The texts the chat's automat refused, a week old (chat-guard.js).
      () => sweepRefusals(env.DB, controller.scheduledTime),
      // The guild wars' rivals drawn as the week starts and their battles
      // fought every evening at 20:00 (guild-wars.js), where they are on;
      // once the Oblężenia Grodów have taken the league's place (1382 A), no
      // new league, the one drawn before them fought to its end.
      () => guildWarsOn() && settleWars(env.DB, controller.scheduledTime),
      // The guilds' Opiekunowie (guild-keeper.js, where GUILD_KEEPER is on): an
      // egg for a guild without one, a new form, a rage and its toll, one gone.
      () => settleKeepers(env.DB, controller.scheduledTime),
      // The guilds' bets with the Czart (guild-bet.js, where GUILD_BET is on): the week's
      // contract laid on the table on Monday, the bet begun or its stakes given back on
      // Friday, won or lost on the Monday after.
      () => settleBets(env.DB, controller.scheduledTime),
      // The Oblężenia Grodów (guild-siege.js, till the Opiekun takes their
      // place): the week's sieges drawn as it starts and every turn ended
      // resolved, for at most 20 s of a run; the rest the next minute. Once he
      // has, those still going on are closed.
      () => (siegesOn() ? settleSieges : closeSieges)(env.DB, controller.scheduledTime, { until: Date.now() + 20000 }),
      // Podbój's territories held 24 hours back with the System, their
      // guilds' members' chests made, and the map's copies counted anew,
      // then and every hour on the hour (conquest.js), where CONQUEST is on.
      () => conquestOn() && settleConquest(env.DB, controller.scheduledTime, { cron: true }),
      // The fives of the Mapa za Bramą that set out or came home, and the
      // strengths of its places opened (guild-map.js, where GUILD_MAP is
      // on), for at most 8 s of a run; the rest the next minute. Before the
      // week gone is frozen: the last fives of a week come home as it ends.
      () => settleMaps(env.DB, controller.scheduledTime, { until: Date.now() + 8000 }),
      // The week gone frozen for every guild, its lands' banners raised and
      // its heroes named (guild-fame.js, 1198 A, 1200 A), once, so they come
      // at midnight, whoever looks first.
      () => championOf(env.DB, controller.scheduledTime),
      // The Drużyny's party events nobody chose in 12 hours settled with
      // their `auto` option, the results not given to every member yet
      // given, and the old ones dropped (party-events.js).
      () => settlePartyEvents(env.DB, controller.scheduledTime),
      // On another server of the game: what was paid there said to the game's
      // own, whose sums come back (money-together.js), every ten minutes.
      () => Math.floor(controller.scheduledTime / 60000) % 10 === 3 && compareSums(env, controller.scheduledTime),
      // And what changed of its characters who have written in the talks with
      // the author, which are there (insight-guests.js).
      () => tellGuests(env),
      // The Google Play purchases not yet settled, and the ones Google voided
      // (payments.js), where the game sells through Google Play.
      () => playMaintenance(env, controller.scheduledTime),
      // The orders of the game's page whose gateway's news has not come,
      // asked about at the gateway (payments.js), where the game sells there.
      () => webMaintenance(env, controller.scheduledTime),
      // The renewals of „Autorski Wgląd” (insight-pass.js) asked about at
      // their gateways, the ones ended by the player ended there, and the
      // quarter's room for the coming ones.
      () => insightMaintenance(env, controller.scheduledTime),
      // The iPhone app's purchases given back at Apple (payments.js), where
      // the game sells there.
      () => appStoreMaintenance(env, controller.scheduledTime),
      // The iPhone app's sign-ins not finished in their minute, forgotten
      // (app-sign-in.js).
      () => forgetSignIns(env.DB, controller.scheduledTime),
      // The links to Apple of accounts deleted, ended there (apple.js),
      // where the game has Apple's service key.
      () => endAppleLinks(env, controller.scheduledTime),
      // The draw on the game's Discord server: drawn at its hour, its
      // winners and the next draw posted by the bot (discord.js), where the
      // bot is set up.
      () => runDiscordDraws(env, controller.scheduledTime),
      // The goods of a creature's own material the old version kept in the
      // seconds before the universal materials took over (#295), moved to
      // them at the top of every hour (legacy-materials.js).
      () => sweepLegacyMaterials(env.DB, controller.scheduledTime),
      // The guilds of one member away for a week dissolved at the top of
      // every hour, their chests' items into the member's Skrzynia Konta
      // (guilds.js, #403).
      () => dissolveAbandonedGuilds(env.DB, controller.scheduledTime),
      // The oldest lines of the guilds' Kroniki, once a day (guild-chronicle.js).
      () => trimChronicles(env.DB, controller.scheduledTime),
    ];
    for (const job of jobs) {
      try {
        // No job reads a bar by the wrong levels (slower-levels.js).
        await levelsReady(env, Date.now());
        await job();
      } catch (error) {
        console.error(error);
      }
    }
  },
};

// A request to the API, in its language: the route's answer, or its error.
// `guest`: the character a player of another server asks in the name of
// (insight-guests.js), for what is answered here for every server. `waitUntil` (`ctx`):
// work that goes on once the answer is out.
async function answer(request, env, url, ctx, guest = null) {
  try {
    // Another server of the game, or this one by its number (door.js); or
    // that other server itself, with words of its own (behind-door.js).
    if (url.hostname === DOOR) {
      await levelsReady(env, Date.now());
      return await behindDoor(request, env, url);
    }
    const server = serverNamed(url.pathname);
    if (server === thisServer()) request = withoutServer(request, url);
    else if (server) {
      const answered = await throughDoor(server, request, env, url, (own, from) => answer(own, env, url, ctx, from));
      if (answered) return answered;
    }
    const matching = routes
      .map((route) => ({ route, params: match(route.parts, url.pathname) }))
      .filter(({ route, params }) => params && route.on());
    if (matching.length === 0) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
    const found = matching.find(({ route }) => route.method === request.method);
    if (!found) {
      throw new ApiError(405, 'method_not_allowed', 'Niedozwolona metoda.', {
        Allow: matching.map(({ route }) => route.method).join(', '),
      });
    }
    // The gateway's news comes from its own server and carries its own
    // signature (payments.js), not a page's origin; so do Discord's clicks
    // (discord.js).
    if (request.method !== 'GET' && !url.pathname.startsWith('/api/payments/notify/') && url.pathname !== '/api/discord/interactions') checkOrigin(request, url);
    // The server clock is the only source of truth about time: the moment
    // the whole request has come (bodyCome).
    await bodyCome(request);
    // The tests' clock (TEST_CLOCK, only where a test turns it on: the
    // league's tests in guild-wars.test.js): a request may give its moment
    // in X-Test-Now, so a test of a week runs the same on any day.
    const now = env.TEST_CLOCK === 'on' && request.headers.has('X-Test-Now') ? Number(request.headers.get('X-Test-Now')) : Date.now();
    // Before anything here reads a bar (slower-levels.js).
    await levelsReady(env, now);
    await fridaysReady(env.DB, now);
    await gladeSince(env.DB, now);
    return await found.route.handler({ request, env, now, params: found.params, waitUntil: (work) => ctx.waitUntil(work), ...(guest && { guest }) });
  } catch (error) {
    if (error instanceof ApiError) return errorResponse(error);
    console.error(error);
    return errorResponse(
      new ApiError(500, 'internal', 'Wystąpił błąd serwera. Spróbuj ponownie za chwilę.'),
    );
  }
}

// The most of a body read before the clock: as much as the biggest that a
// route takes, a bug report's picture (bugs.js). A bigger one is the
// route's to refuse, as before.
const BODY_WAIT_BYTES = BUG_IMAGE.form + 64 * 1024;

// Waits until the request's body has come, up to BODY_WAIT_BYTES, reading a
// copy of it: a body sent slowly (its first byte before midnight, the rest
// after) would else give a handler that reads it before the character the
// time of its first byte, not of its end (the code review, 0.2.71: such a
// request bought the Pustelnik's Punkty Czasu of the day gone, redrew the
// quests of the day before over the new day's, and started a profession's
// work back in time, alongside an exploration). The handler then reads the
// body from memory.
async function bodyCome(request) {
  const reader = request.body ? request.clone().body?.getReader() : null;
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) return;
    size += value.byteLength;
    if (size > BODY_WAIT_BYTES) {
      await reader.cancel().catch(() => {});
      return;
    }
  }
}

// The most questions one check may ask of the database in a row.
const MOST_ASKS = 20;

async function health({ request, env, now }) {
  // For the check after a deployment (tools/smoke-test.mjs), as the server
  // runs beside its database and not beside the player (placement in
  // wrangler.jsonc): how long the answers to `X-Ask` questions take, one
  // after another (`wait`, in ms), and whether the address the caller says
  // it has is the one the server sees (`address`): the limits by network
  // (throttle.js) go by it.
  const asks = Math.min(MOST_ASKS, Math.max(0, Math.floor(Number(request.headers.get('X-Ask')) || 0)));
  const said = request.headers.get('X-Address');
  const from = Date.now();
  for (let asked = 0; asked < Math.max(1, asks); asked += 1) await env.DB.prepare('SELECT 1').first();
  const checks = { ...(asks > 0 && { wait: Date.now() - from }), ...(said && { address: said === request.headers.get('CF-Connecting-IP') }) };
  // On the test version only (TUTORIAL_TESTS), the same of the country
  // Cloudflare gives a request (`request.cf`), which the payments need: it
  // shows whether both come along through the door to server 1 (door.js).
  if (env.TUTORIAL_TESTS === 'on' && request.headers.has('X-Country')) checks.country = request.headers.get('X-Country') === request.cf?.country;
  // On another server of the game: whether it and the game's own hear each
  // other, to count their money as one (money-together.js).
  if (asks > 0 && thisServer() !== '0') checks.together = await compareSums(env, now).then(() => true, () => false);
  // `google`: whether the Google sign-in buttons can show; `registration`:
  // whether new accounts can be made (not on the test version); `english`:
  // whether the page offers English beside Polish (only the test version);
  // `levels`: "waiting" as long as the game plays by the levels of before
  // (slower-levels.js).
  return json({ ok: true, time: now, version: env.APP_VERSION, google: googleConfigured(env) && (!iosApp() || appSignInOn(env)), ...(iosApp() && { apple: appSignInOn(env), push: apnsOn(env) }), registration: registrationOpen(), english: englishOn(), ...(serverPace() !== ownPace() && { levels: 'waiting' }), ...checks });
}

// The content is one for a version of the game in a language, so a page that
// names both in the address (src/client/state.js) keeps it until the next
// version. The iPhone app's follows the Salon Gier's switch too (parlour.js)
// and is asked for each time, and so is anybody's as long as the game plays by
// the levels of before (slower-levels.js).
function contentKept(request, env) {
  const asked = new URL(request.url).searchParams;
  const same = asked.get('v') === env.APP_VERSION && asked.get('lang') === language() && !iosApp() && serverPace() === ownPace();
  return same ? { 'Cache-Control': 'private, max-age=31536000, immutable' } : {};
}

// The English of the page's own texts (data/en/strings.json), in a request
// in English; nothing in Polish, the page's own language.
function strings() {
  return json({ language: language(), strings: pageDictionary() });
}

// Browsers always send Origin with POST requests made by fetch; a foreign one is refused.
function checkOrigin(request, url) {
  const origin = request.headers.get('Origin');
  if (origin !== null && origin !== url.origin) {
    throw new ApiError(403, 'forbidden_origin', 'Odrzucono żądanie z innej strony.');
  }
}
