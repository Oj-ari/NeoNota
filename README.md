# NeoNota – perheen terveyspäiväkirja

NeoNota on puhelimen kotinäytölle asennettava päiväkirja, johon koko perhe voi kirjata oireita ja kotimittauksia. Kirjauksista saa raportin lääkärille tai hoitajalle.

**Mitä sillä voi kirjata**
- Päänsärky: voimakkuus kasvoasteikolla 0–10, kesto, paikka, laatu, oireet, mahdolliset laukaisijat, lääke ja sen teho. Merkinnän voi myös sanella tai kirjoittaa omin sanoin, ja sovellus täyttää lomakkeen.
- Mittaukset: PEF (kolme puhallusta, myös avaavan lääkkeen jälkeen), kotiverenpaine (kaksi mittausta), happisaturaatio, paino, lämpö, verensokeri ja omat mittaukset.
- Lääkkeet, uni, päivän vointi, muut oireet ja muistiinpanot.
- Uni napin painalluksella: *Nukahti nyt* ja *Heräsi nyt*, ja sovellus laskee nukutun ajan.
- Etusivun kirjaustyyppien järjestys ja näkyvyys henkilökohtaisesti (Asetukset → Etusivun pikavalinnat).
- Vanhojen tietojen tuonti Excelistä tai Google Sheetsistä (Asetukset → Tuo vanhat tiedot), valmis CSV-pohja mukana.
- Useampi henkilö samassa sovelluksessa.

**Seurannat ja muistutukset**
Valmiit pohjat: PEF-seuranta 2 viikkoa, kotiverenpaineen mittausviikko, happisaturaatio, painonseuranta, iltamerkintä ja lääkemuistutus. Muistutukset lisätään toistuvina tapahtumina Google-kalenteriin (Android) tai kalenteritiedostona (.ics, esim. iPhone). Etusivu näyttää, mitkä päivän mittaukset on tehty.

**Raportti**
Raportti valitulta aikaväliltä: päänsärkypäivät 30 päivää kohden, kalenteri, laukaisijat, lääkepäivät, PEF-seurantataulukko, verenpaineen keskiarvot aamuin ja illoin sekä kuvaajat. Tiivistelmän voi kopioida esimerkiksi Maisan viestiin, ja koko raportin voi tulostaa tai tallentaa PDF:ksi.

## Tietosuoja
Kaikki tiedot tallentuvat vain laitteen selaimeen. Mitään ei lähetetä palvelimelle, eikä tiliä tarvita. Ota varmuuskopio säännöllisesti Asetukset-sivulta.

## Ei lääkinnällinen laite
NeoNota on muistiinpanoväline. Se laskee määriä ja keskiarvoja, mutta ei tulkitse mittauksia eikä anna hoito-ohjeita. Toimi aina lääkärin tai hoitajan ohjeiden mukaan.

## Asennus puhelimeen
- **iPhone:** avaa sovelluksen osoite Safarissa → Jaa → *Lisää Koti-valikkoon*.
- **Android:** avaa osoite Chromessa → ⋮ → *Asenna sovellus*.

## Julkaisu
Sovellus on pelkkiä staattisia tiedostoja (HTML, CSS, JavaScript). GitHub Pagesissa: *Settings → Pages → Deploy from a branch → main / (root)*.

Testausvaiheessa hakukoneita pyydetään jättämään sivu pois (`robots.txt` ja `noindex`). Kun sovellus halutaan julkiseksi, poista ne.

## Lisenssi
MIT © 2026 Tuomas Ojanperä. Perheen oma projekti, tukea ei luvata.
