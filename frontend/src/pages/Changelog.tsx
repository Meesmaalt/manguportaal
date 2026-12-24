import { Link } from 'react-router-dom'
import { APP_VERSION } from '@/lib/version'
import { useI18n } from '@/i18n/I18nContext'
import { ArrowLeft } from 'lucide-react'

const ENTRIES: { v: string; items: string[] }[] = [
  { v: '3.37.0', items: [
    'Kinnistu Deal telefonis: vajuta kaarti ja vali „Mängi“ või „Panka“; lohistamist pole vaja',
    'Majade ja hotellidega saab maksta; katkise komplekti hoone läheb panka, mitte ei kao. Lisatud „Maksa automaatselt“',
    'Märguanne (värin, heli, kuma), kui on sinu käik, vastus või makse; käsi on sorditud',
    'Teleri edetabeliriba, suuremad portreed ja aktiivse mängija esiletõst',
    'Veateated kaovad ise; õpetus kirjeldab uut puudutusega mängu. Käigulõpu kell talub ajutisi vigu; adminis „Kontrolli serveriosa ja skeemi“',
    'PocketBase’i image sisaldab hooks’i ja migratsioone: uuendus = git pull + redeploy',
  ] },
  { v: '3.36.0', items: [
    'Kinnistu Deal: lohista kaart mängualale või panka, telefoni kerimist segamata',
    'Sihtimise valgusjoon, tegelikust kaardist algav lend ja helendavad maandumised',
    'Nikerdatud mängulaud, interaktiivne latern ja hammasratas, töölaual kaardilehvik',
  ] },
  { v: '3.35.0', items: [
    'Kinnistu Deal: ühesugune vastuseaken ei reeda kaitsekaarti; tühistusele saab vastata oma kaitsekaardiga',
    'Üle seitsme kaardi puhul valib mängija ise ülejäägi; viimase kaardikäigu järel 5 sekundi automaatne käigulõpp',
    'Kaardid lendavad käest lauale ja mängijate vahel; teated jätavad laua nähtavaks',
    'Parandatud maksmine, tühja käe täitmine, tegevuskaartide pangastamine ja kinnistute vahetus',
  ] },
  { v: '3.34.0', items: [
    'Kinnistu Deal: kaardiareeni laud, portreed, käigukristallid ja kinnistukaartide rivistus',
    'UNO Flex: graafiline laud, privaatne telefonikäsi, Flex-jõud, UNO tabamine ja +4 vaidlustamine',
    'Uno käigud valideeritakse PocketBase’is tehinguna; korduv päring ei rakendu kaks korda',
  ] },
  {
    v: '3.33.0',
    items: [
      'Kinnistu Deal: graafilised linnaosad, hooned, vabad krundid ja majade/hotellide vaade telefonis ning TV-s',
      'Sõnaseletus: ajaring, paus ja jätkamine, paki edenemine ning finaali punktikokkuvõte',
      'Viimane püsti: selgem elude vaade ja viimase elukaotuse tagasivõtmine',
      'Tõde või tegu: kaardid ilma kordusteta; peomängudes nähtav paki lõpp ja lähtestamine',
      'Mängujuhi lisavalikud on kokku klapitud; mängud ja redaktorid laaditakse vajadusel',
    ],
  },
  {
    v: '3.32.0',
    items: [
      'Struktureeritud ja kontekstipõhine mängujuhi (Host) juhtpaneel (Kuldvillak, Rooside sõda jt mängud)',
      'Eraldatud ja organiseeritud kategooriad: Mängutegevused, Tiimide haldus, TV & Buzzer, Helipult ning Seaded',
      'Kompaktne aktiivse buzzeri teavitusriba koos ühe-klõpsu tühjendusega',
      'Puhtam ja ülevaatlikum mängulaud ilma vertikaalselt kuhjuvate juhtpaneelideta',
    ],
  },
  {
    v: '3.31.0',
    items: [
      'Täiustatud ja struktureeritud administraatori juhtpaneel (kontekstipõhised vahekaardid: Mängupakid, AI, Helid, Süsteem)',
      'Selgem pakkide haldus ja eraldatud tegevused (Ametlik, Avalik, Muutmine, Kustutamine)',
      'Parandatud ülevaatlikkus ning süsteemi diagnostika vaade',
    ],
  },
  {
    v: '3.30.0',
    items: [
      'Parandatud mängude AI genereerimise aken ja käitlemine (kõrvaldatud funktsiooni kutsumise viga)',
      'Täiustatud otsene ja serveripoolne Gemini API päringute töökindlus',
      'Uuendatud rakenduse ja jaluse versioon v3.30.0',
    ],
  },
  {
    v: '3.29.0',
    items: [
      'Gemini AI: lisatud reaalajas mudelite pärimine Google API-st (Admin paneelis nupuga)',
      'Mudelite dünaamiline valik ja visuaalsed kiirvaliku nupud',
      'Kuldvillaku ja teiste mängupakkide automaatne mitmekeelne tõlketugi',
    ],
  },
  {
    v: '3.28.0',
    items: [
      'Täielik Google Gemini AI integreerimine (Miljonär, Blitz, Kuldvillak, Rooside Sõda, Alias)',
      'Mitmekeelne AI tõlkimine (eesti, inglise, soome, vene jne)',
    ],
  },
  {
    v: '3.23.0',
    items: [
      'Rohkem heliüleslaadimise kohti (FX, Blitz, Kuldvillak, Deal…)',
      'playFx eelistab üleslaetud faile, muidu süntees',
      'Tugevamad lehe/mängu animatsioonid (kaardid, nupud, Blitz)',
    ],
  },
  {
    v: '3.22.3',
    items: [
      'Eemaldatud game-show topbar (LIVE riba)',
      'Täisekraan peamises menüüs + klahv F',
      'TV: zoom/täisekraan nurgas, mitte teises ribas',
      'Hosti vaates peidetud footer (puhtam lava)',
    ],
  },
  {
    v: '3.22.2',
    items: [
      'Kasutaja UX: vähem dubleeritud hosti/TV linke',
      'TV lobby QR liitumiseks; kood peidus vooru ajal',
      'Tagasi hosti (peidetud mängija/TV/buzzer vaates)',
      'Login: jätka ilma kontota; „Loo konto“',
      'Blitz checklist ja auto/käsitsi järgmine küsimus',
      'Buzzer/Blitz: selgem „pole sisselogimist“',
    ],
  },
  {
    v: '3.21',
    items: [
      'TV ühendus avaneb automaatselt, kui pole LIVE',
      'Tühi settide nimekiri: lingid galeriisse ja admini seedi',
      'Changelog lehel',
      'Blitz pildi suuruse hoiatus redaktoris',
    ],
  },
  {
    v: '3.20',
    items: [
      'Helide üleslaadimine adminis (game_sounds)',
      'Admin superuser ei hävita tavakasutaja sessiooni',
    ],
  },
  {
    v: '3.19',
    items: ['Blitz tiimikaptenid', 'Kinnistu Deal esimese käigu meeldetuletus'],
  },
  {
    v: '3.18',
    items: ['Settide galerii', 'Kinnistu Deal peo lobby'],
  },
]

export default function Changelog() {
  const { t } = useI18n()
  return (
    <div className="max-w-2xl mx-auto px-5 py-10 sm:py-12">
      <Link to="/" className="inline-flex items-center gap-1.5 text-stone hover:text-cream text-xs mb-6 transition-colors">
        <ArrowLeft size={14} /> {t('packBack')}
      </Link>
      <div className="pb-6 border-b border-hairline mb-8">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-cream mb-1.5">
          {t('changelogTitle')}
        </h1>
        <p className="font-mono tabular-nums text-gold text-xs">Praegune versioon · v{APP_VERSION}</p>
      </div>
      <div className="space-y-4 border-l border-hairline pl-5">
        {ENTRIES.map((e, idx) => (
          <section key={e.v} className="relative rounded-xl bg-surface border border-hairline p-5">
            <span
              className={`absolute -left-[25px] top-6 w-2 h-2 rounded-full ${
                idx === 0 ? 'bg-gold' : 'bg-stone/50'
              }`}
              aria-hidden="true"
            />
            <div className="flex items-baseline gap-2.5 mb-2.5">
              <h2 className="font-mono tabular-nums text-sm font-semibold text-gold">v{e.v}</h2>
              {idx === 0 && <span className="text-[11px] text-stone">Uusim</span>}
            </div>
            <ul className="text-sm text-cream/80 space-y-1.5 leading-relaxed list-disc pl-4 marker:text-stone/60">
              {e.items.map((it) => (
                <li key={it}>{it}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
