# the epic skins' names, descriptions and effects, written into ocena/teksty.json for the classes given
import json,sys
T=[
{"klasa":"Wojownik","plik":"wojownik","nazwa":"Duch Gór","nazwaEn":"Mountain Spirit",
 "opis":"Kamienny olbrzym z ośnieżonymi szczytami na barkach, sosnami na zboczach i wodospadem, który spływa po ramieniu.",
 "opisEn":"A stone giant with snowy peaks on the shoulders, pines on their slopes and a waterfall running down the arm.",
 "efekty":"Wodospad płynie bez przerwy i rozbija się w mgiełkę, wiatr zwiewa śnieg ze szczytów, a nad barkiem błyska mała burzowa chmura. W chodzie spod stóp sypią się kamyki i w śladach wyrasta mech z drobnymi kwiatkami, a w jeździe za postacią ciągnie się długa smuga śnieżnego pyłu.",
 "wierzchowiec":"Siada bokiem jak każdy jeździec: jedna kamienna noga zwisa prosto w dół, młot wisi na plecach, a wodospad spływa po boku wierzchowca."},
{"klasa":"Łucznik","plik":"lucznik","nazwa":"Ptak z Wyraju","nazwaEn":"Bird of Vyraj",
 "opis":"Głowa sokoła, szmaragdowe pióra, złota zbroja i wielki ogon pełen świecących pawich oczek.",
 "opisEn":"A falcon's head, emerald feathers, golden armour and a great tail full of glowing peacock eyes.",
 "efekty":"Oczka na ogonie zapalają się falą, jedno po drugim, czub i tren kołyszą się na wietrze, a cięciwa świeci. W chodzie z piór sypie się świetlisty puch i na ziemi zostają gasnące pawie oczka, a w jeździe ogon ciągnie się za wierzchowcem jak świecący tren.",
 "wierzchowiec":"Siada bokiem jak każdy jeździec, a ogon składa się za siodłem w długi tren, który płynie nad zadem wierzchowca i nie zasłania jego głowy ani nóg."},
{"klasa":"Mag","plik":"mag","nazwa":"Chmurnik","nazwaEn":"Thunderhead",
 "opis":"Żywa burza: barki z chmur, korona z piorunów i wir deszczu zamiast nóg.",
 "opisEn":"A living storm: shoulders of cloud, a crown of lightning and a whirl of rain in place of legs.",
 "efekty":"W chmurach przeskakują błyskawice i na chwilę rozświetlają całą postać, wir kręci się bez przerwy, a pod nim chlapie deszcz. W chodzie i w jeździe ciągnie za sobą długą burzową chmurę, z której leje deszcz i biją pioruny, a na drodze zostają kałuże i iskry.",
 "wierzchowiec":"Nóg nie ma, więc wir rozlewa się na siodle w burzowy obłok: otula grzbiet wierzchowca, a z boku zwisa tam, gdzie inni mają nogę, i pada z niego deszcz."},
{"klasa":"Kleryk","plik":"kleryk","nazwa":"Latarnik Dusz","nazwaEn":"Lantern-Bearer of Souls",
 "opis":"Postać z kutego żelaza: latarnia zamiast głowy, ogień w piersi i koło pełne świec i kolorowych zniczy.",
 "opisEn":"A figure of wrought iron: a lantern for a head, a fire in the chest and a wheel full of candles and coloured grave lights.",
 "efekty":"Każdy płomień drży osobno, każdy znicz świeci swoim kolorem, a z ognia w piersi lecą w górę iskry. W chodzie za postacią zostaje rząd małych zniczy, które gasną jeden po drugim, a w jeździe latarnie kołyszą się i rysują w powietrzu smugi światła.",
 "wierzchowiec":"Płaszcz opada po boku wierzchowca aż do strzemienia i rozwiewa się w granatową mgłę z ognikami, a koło ze świecami stoi za plecami jeźdźca."},
{"klasa":"Cień","plik":"cien","nazwa":"Zmierzchnica","nazwaEn":"Death's-Head Hawkmoth",
 "opis":"Ćma w indygowym pancerzu, ze świecącymi czaszkami na skrzydłach, futrzanym kołnierzem i sztyletami z kości.",
 "opisEn":"A moth in indigo armour, with glowing skulls on the wings, a fur collar and daggers of bone.",
 "efekty":"Skrzydła oddychają i drżą, a czaszki na nich rozżarzają się i przygasają. W chodzie i w jeździe ze skrzydeł sypie się świecący pył, który ciągnie się za postacią długą smugą i powoli gaśnie.",
 "wierzchowiec":"Siada bokiem jak każdy jeździec, a skrzydła ma złożone do tyłu jak pelerynę na wietrze, tuż nad grzbietem wierzchowca, więc nie zasłaniają jego głowy ani nóg."},
]
want=sys.argv[1].split(',')
json.dump([t for t in T if t['plik'] in want],open('/tmp/claude-0/s/948221237035/scratchpad/skins/ocena/teksty.json','w'),ensure_ascii=False,indent=1); print('ok',want)
