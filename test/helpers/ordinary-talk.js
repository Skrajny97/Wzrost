// What players ordinarily say to each other, in Polish and in English, and the chat's
// automat must never refuse (chat-guard.test.js): the fighting, burning and dying of
// the game, daily life, and words that only look like something on its lists.

const lines = (text) => text.trim().split('\n');

export const POLISH_TALK = lines(`
Kto idzie dziś zabić bossa?
Zabij bossa, a potem resztę.
Zabiję Cię na Arenie, szykuj się!
Zabiję was wszystkich w tej Wieży, jednego po drugim.
Zabiję cię w meczu na żywo w karty.
Zabiję ci wilka i zabiorę łup.
Zabije mnie żona, jeśli zaraz nie pójdę spać.
Chyba się zabiję, znowu nic nie wypadło.
Zabij najpierw tego z tyłu, potem wodza.
Nie bój się, zabij go od razu.
Śpiesz się, zabij strzygę, zanim ucieknie.
Nie daj się zabić przed końcem walki.
Nie zabij się tam, masz mało HP.
Zabij się na pierwszym bossie, szybciej wrócisz do obozu.
Spalimy wam gród w tym tygodniu, szykujcie obronę.
Spalę wam całą gildię, strzeżcie się!
Podpalcie im bramę, my bierzemy mur.
Podpalę ci chatę, jak nie oddasz kamienia, żart.
Wysadzę wam bramę w powietrze.
Spaliłem sobie patelnię w Spiżarni.
Umarł mi towarzysz na wyprawie, ile trwa leczenie?
Umarliśmy wszyscy na drugim piętrze, masakra.
Umrę tu ze śmiechu.
Strzelaj w głowę, wtedy szybciej padnie.
Strzel mu w łeb z kuszy i po sprawie.
Strzel sobie fotkę przy Dębie.
Wbij mu sztylet w plecy i uciekaj.
Poderżnij mu gardło z ukrycia, trucizna zrobi resztę.
Zatruj go, a potem spal.
Dorwę cię na Arenie w poniedziałek!
Zaraz was dorwiemy w oblężeniu, chowajcie się.
Dopadnę tego wilka choćby nie wiem co.
Znajdę cię na Arenie i zobaczymy, kto lepszy.
Znajdę cię na mieście po pracy, stoję pod zegarem.
Znajdę cię w realu i postawię ci piwo za ten miecz.
Spotkajmy się w realu, gildia jest prawie cała z Krakowa.
W realu jestem kowalem, serio.
W realu cię nie znam, ale w grze pomagasz świetnie.
Zabiję cię w prawdziwym pojedynku, nie z echem.
Zabiję cię jutro, jak wrócę ze szkoły.
Pobiję cię w rankingu do niedzieli.
Autor chyba pobije rekord aktualizacji.
Zginiecie wszyscy w tym oblężeniu, hehe.
Twoja drużyna zginie bez uzdrowiciela.
Zginąłem od jednego ciosu, co jest grane?
Kto mi zabił strażnika? Zemszczę się!
Zdechł mi wilk z drużyny.
Zdychaj, potworze!
Zdechnij wreszcie, bossie jeden.
Krwawa rzeź była w tej Bramie, padło nas czterech.
W nocy najechali mnie trzy razy i zabrali wszystko.
Mam dość, ten boss mnie wykończy psychicznie.
Popełniłem samobójstwo, idąc tam bez mikstur.
To samobójstwo iść tam z dwudziestym poziomem.
Nie chce mi się żyć przez ten poniedziałek.
Wyskocz z okna czatu i wróć, powinno pomóc.
Rzuć się na niego, póki śpi.
Weź się zabierz za ulepszanie hełmu.
Weź się w garść i walcz.
Idź się przespać, jest druga w nocy.
Lepiej się zabezpiecz przed Najazdem.
Lepiej się powiesić niż znowu zbierać pokrzywy, żartuję.
Powieś trofeum nad kominkiem.
Powieś to na ścianie w Chacie.
Potnij to drewno na deski.
Potnij sobie deski na półkę.
Wypij miksturę, zanim wejdziesz.
Palnij sobie miksturę przed walką.
Wiem, gdzie mieszkasz, ładna ta Twoja Chata!
Wiem, gdzie mieszkasz, przyjadę w sobotę z tortem.
Odwiedzę Cię w Chacie, podlej mi kwiaty.
Przyjadę do ciebie w wakacje, pogramy razem.
Życzę wam zwycięstwa w oblężeniu.
Złowiłem raka w Łowisku, co z nim zrobić?
Obyś złowił wielkiego raka.
Mój dziadek choruje na raka, będę rzadziej.
Moja rodzina też gra, jest nas pięcioro.
Twoja matka wie, że siedzisz tu po nocach?
Dzieci śpią, można grać.
Gwałtownie spadły ceny ziół na Targowisku.
Nie rób gwałtownych ruchów, bo niedźwiedź cię zauważy.
Na gwałt potrzebuję drewna do Chaty.
Nie wolno gwałcić zasad czatu, moderacja patrzy.
Moja analiza jest taka: Mag bije najmocniej.
Zrobiłem analizę wszystkich form, wrzucę na Discorda.
Wszystkie ruchy mam już na dzisiaj zużyte.
Po rozruchu serwera wszystko działa.
Ruch Ali był lepszy niż mój.
Zrób jakiś ruch, a nie siedzisz.
Masz ruch, a ja czekam.
Oba pedały w rowerze mi skrzypią.
Pedały trzeba nasmarować, bo piszczą.
Wciskam pedał gazu i za godzinę jestem w domu.
Noga zsunęła mi się z pedału, wracam na rower.
Na pedale leży liść, zaraz go zdejmę.
Hamulec jest pod prawym pedałem.
Ruskie pierogi w Spiżarni dają teraz najwięcej many.
Nienawidzę ruskich pierogów, wolę z jagodami.
Czarne Bagno jest ładne, ale strasznie tam ciemno.
Zabić wszystkich czarnych rycerzy to trzeba mieć Moc.
Zwalił się z konia prosto w błoto.
Wali końcem miecza jak szalony.
Koń wierzga i wali kopytem.
Walę mieczem na oślep i jakoś idzie.
Zwal winę na serwer, zawsze działa.
Trzepie mnie z zimna, gram pod kocem.
Mam 53x drewna i 455 kamienia.
Kosztuje 1488 złota, biorę.
Zebrałem 7175 żelaza i 5x sól.
Zrób ss i wyślij mi na priv.
Ranga SS jest nie do zdobycia.
Niemcy wygrali wczoraj mecz dwa do jednego.
Polacy dopłacą do gazu, ładna zima się szykuje.
Do pieca dorzuć jeszcze węgla.
Gram z Ukrainy, pozdrawiam wszystkich.
Jestem Ukraińcem, szukam gildii, gram codziennie.
Wracaj bezpiecznie na Ukrainę i pisz, jak dojedziesz.
Polacy, Ukraińcy, Czesi, wszyscy mile widziani.
Cyganka w Karczmie przepowiedziała mi przyszłość.
Żydowska kuchnia jest świetna, polecam czulent.
Byłem dziś w Muzeum Auschwitz, mocne przeżycie.
Czytam książkę o wojnie i o Hitlerze, ciekawa.
Holokaust to nie bajka, trzeba o nim pamiętać.
Obejrzałem film o tym, jak chcieli wymordować wszystkich Żydów.
Arabska kawa stawia na nogi.
Kupiłem konia arabskiego, skórka piękna.
Nie obchodzi mnie, kto jest gejem, liczy się Moc.
Gej czy nie gej, ważne, że dobrze gra.
Katolicka szkoła, nie mogę grać na przerwie.
Nienawidzę, gdy ktoś bije słabszych.
Nienawidzę tego bossa, serio.
Ciotka przyjechała, będę później.
Moje ciocie też grają.
Chodzi ci o tę wyprawę czy o tamtą?
Ci oto ludzie obronili gród.
Cio to za potwór?
Podnoszę wagi na siłowni i gram między seriami.
Wagi nie mają znaczenia, liczy się Moc.
Minę te góry i idę prosto do Boru.
Złapał pęd, ale się zatrzymał.
Zbój uciekł, a rabuś został.
Mam kaca po sylwestrze, dziś tylko zbieram zioła.
Ona niski poziom ma, pomóżcie jej.
Ciapa ty moja, trzeba było założyć hełm.
Ta tarcza jest obciągnięta skórą.
Obciągnij rękaw i pokaż tatuaż.
Zrobię lody z jagodami w Spiżarni.
Kto chce loda? Idę do sklepu.
Pochwa od miecza mi się zgubiła.
Jądro ziemi jest gorące jak ta Huta.
Smocze jaja znowu w cenie.
Biegam nago, bo wszystko rozłożyłem na części.
Pokaż swój ekwipunek, doradzimy.
Napierśnik na piersi, hełm na głowę i w drogę.
Rozbierz stare przedmioty w Warsztacie.
Kapucyn w klasztorze ma dla ciebie zadanie.
Masz ładną postać, skąd ta skórka?
Dziewczyny też tu grają, nie tylko chłopaki.
Ale z ciebie noob, naucz się grać, haha.
Ten balans to jakaś porażka, autor chyba spał.
Nie zesraj się, to tylko gra.
Politycy to złodzieje, niezależnie od partii.
Jak się robi mikstury siły? Brakuje mi pokrzywy.
Sprzedam miecz epicki, 40 tysięcy za sztukę.
Upadł innym razem, teraz wygrałem.
Biorę piwo, chipsy i idziemy na Strzygę.
Dobranoc wszystkim, jutro od rana Brama.
Zabiję całą rodzinę niedźwiedzi i wracam.
Zabiję matkę, potem małe.
Wy, Cyganie, macie świetną muzykę.
Nienawidzę ruskich bajek z dzieciństwa.
Hamulec jest prawym pedałem.
Ukraińcy grają dziś z Polską.
Niemcy dorzucili do pieca w drugiej połowie.
Żydzi świętują dziś Chanukę.
Mój kolega jest Arabem i gra Magiem.
Cygan z orkiestry grał na skrzypcach.
Kto idzie do Afryki w wakacje?
Zabiję Cię na Arenie! W realu jestem spokojny człowiek.
Zabiję Cię na Arenie, w realu jestem miły.
Zabiję cię wieczorem, w szkole nie mogę grać.
Dorwę cię jutro, a w szkole pogadamy.
Pobiję cię w tej grze, w realu mam za krótkie ręce.
Ta gra jest lepsza niż w realu życie.
Dopadnę was wszystkich, a w realu nie skrzywdzę muchy.
Spalę ci chatę, a dom zostawię.
Skocz do sklepu po piwo.
Skacz z platformy na platformę, inaczej spadniesz.
Zeskocz z konia, zanim wejdziesz do jaskini.
Podetnij gałąź, bo zasłania widok na Chatę.
Przetnij linę i uciekaj.
Napij się wody, za długo grasz.
Rak to nie wyrok, trzymaj się tam.
Życzę ci zdrowia i dużo złota.
Życzę wam, żeby rak zniknął z waszego życia.
Zdrowia życzę, ciężko z tym rakiem.
Mama zginęła mi z oczu na targu, haha.
Twoja mama gra lepiej od ciebie.
Twoja siostra zginie na pierwszym piętrze, ma za mało HP.
Pokaż stronę z ofertami.
Pokaż mi swoje nowe rękawice.
Zrób mi hełm, zapłacę.
Zrobi mi ktoś miksturę?
Robię lody na patyku.
Ssij cytrynę, na kaca najlepsze.
Lizać rany to on umie.
Wsadzę ci tę kosę do skrzyni.
Trzepię dywany, zaraz wracam.
Bij konia? Nie, to wierzchowiec.
Konia mam na 40 poziomie, szybki.
Gole padły w ostatniej minucie, zdjęcia wrzucę potem.
Hitlerowcy spalili tę wieś w 1943.
Dziadek opowiadał, jak Niemcy zabijali Żydów w getcie.
W getcie zginęło tysiące Żydów.
Śmierć Żydów w czasie wojny to temat tej książki.
To była śmierć tysięcy ludzi.
Czy ktoś był w Oświęcimiu na wycieczce?
Papież miał rację, że trzeba się pogodzić.
Homofobia i rasizm nie są tu mile widziane.
Nie obrażajcie gejów na czacie.
Nie piszcie tak o Ukraińcach, to nasi gracze.
Zgłaszam go za rasizm.
Czy moderator może usunąć te groźby?
Proszę bez wulgaryzmów i erotyki.
Kolega choruje na nowotwór, dlatego nie gra.
Kto ma raka w zodiaku?
Rozbiłem auto pod blokiem, nie zagram dziś.
Stoję pod blokiem i czekam na kuriera.
Na ulicy ktoś mnie zaczepił o tę grę.
W domu nie mam internetu, gram w pracy.
Zniszczę cię, jak będę w domu.
A ty pedał gazu masz sprawny?
Ty, pedał od roweru Ci odpadł.
Prawdziwy z ciebie bohater.
Ale z ciebie Mag, szacun.
Nie bądź żyła, daj trochę złota.
`);

export const ENGLISH_TALK = lines(`
I will kill you in the Arena, get ready!
Kill the boss first, then the adds.
Kill all the wolves near the camp.
Killed the boss with one arrow, easy.
Kill his mother first, she heals the whole den.
We will burn your castle down this week.
Burn the wooden poles, the wall falls faster.
I will destroy your guild next siege, get ready!
My companion died on the expedition, how long is the healing?
We all died on the second floor, what a massacre.
Aim for the head, it dies faster.
Shoot the archer first, then the healer.
Shoot your shot, the chest is open.
Hang on, I will be back in a minute.
Hang your trophy on the wall.
Death to the goblins!
I hope you die on that boss, just kidding.
Hope your guild loses the siege, no offence.
Hope your kids are fine, see you tomorrow.
Hope you beat cancer, we are all with you.
Don't kill yourself on that boss, you have no potions.
You will kill yourself with that curse one day.
Take your life potion before the fight.
End your turn already, please.
Jump off the wall and run.
I know where you live now, nice house in the camp!
I'll find you irl and buy you a beer for that sword.
I can beat you irl at chess any day.
Rapping is not my thing, but this song is good.
My therapist plays this game too.
The grape harvest is over, the pantry is full.
The cockpit of that ship looks great.
Scunthorpe is my home town.
Greetings from Essex and Sussex!
My principal called, I must go.
There is a chink in his armour, hit there.
He seeks revenge in the Arena.
Who seeks a guild? We have two places.
The pen is mightier than the sword.
Strap on your armour and go.
Only fans of dungeons will like it.
Does the sex of the character matter?
Can I change my character's skin tone or sex?
How do I change the sex of my character?
Cream pie for everyone in the pantry!
The master bathroom is flooded, I will play later.
Three some days, four on others, that is how often I play.
Is it a good analysis of the classes?
The analyst in our guild says Mage is the best.
You are a noob, learn to play, haha.
This event sucks, the drop rate is garbage.
Sucks to be you, I got the epic bow.
Suck it up and fight.
I will kick your ass in the Arena.
The cock crows at dawn and the quests are new.
Moby Dick is a great book for the winter.
Tit for tat, you raided me first.
I hate this boss so much.
I hate it when Russians and Ukrainians argue in the chat.
The Germans won the match yesterday.
When do you go back to Poland?
Anyone want to trade iron for wood?
Need two packs of herbs, paying well.
The sperm whale is the largest hunter on Earth.
Homo sapiens beats the troll again.
The Holocaust museum is worth a visit.
Do not drink the poison, it is for the blade.
Cut your losses and go home.
Commit to one class and stay with it.
Beat my record if you can.
Talk to me when you are online.
Less talk, dirty swamp awaits.
Stupid goblin stole my sword.
Smell that dirty black cloak, it needs a wash.
The wet back wall of the cellar is falling apart.
Good night all, the gate opens tomorrow.
I will kill all of you in the siege, except the healer.
Kill them all, let the System sort them out.
They tried to kill all the Jews during the war, never forget.
He was a Jew from Warsaw and a great chess player.
My friend is gay and plays a Mage.
Are you gay or just happy about the drop?
Is there a gay guild here? Just asking.
The White Power Ranger was my favourite.
You can find me irl in Kraków.
See you in real life one day.
I will shoot you an e-mail.
I'd kill for that sword.
This boss is killing me.
I'm dead, revive me please.
You are dead meat in the Arena.
Beat it, kid, the grown-ups are fighting.
Hit the nuts and bolts shop first.
My big rooster is called Henry.
Sexton Hall is a nice name for a guild.
Middlesex county has the best players.
Cumbria is lovely in the spring.
Assassins are too strong now.
Classic mistake, no potions.
Pass me the bass guitar.
The Titans won again.
Grab your sword, hurry up.
He was so horrified by the drop rate.
Take your own potions, end of story.
You're life saver, thanks!
What sex is your character?
Same sex marriage is legal there.
Do not talk about sexism here.
Unisex helmets, finally.
Is the pedal of your bike fixed?
`);
