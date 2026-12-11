# Changelog

Home Assistant toont dit bestand bij het updaten van de add-on.

## 0.9.0

- Dashboard toont nu vier duidelijke kerncijfers (totaal inkomsten, reeds
  uitgegeven, nog te betalen, vrij te besteden) en een visuele
  voortgangsbalk per potje in plaats van alleen tekst.
- Inzicht heeft nu echte grafieken: een lijngrafiek van inkomen versus
  uitgaven over de laatste 12 maanden (met tooltip), en een gerangschikte
  staafgrafiek voor de gemiddelde besteding per categorie.

## 0.8.0

- De instel-wizard heeft nu een vierde, overslaanbare stap om meteen je
  vaste lasten (huur, verzekeringen, abonnementen) toe te voegen, zodat je
  dat niet achteraf apart bij Budget hoeft te doen.

## 0.7.1

- Budget-pagina: het blok waar je het blijvende budget per potje instelt
  heet nu "Budget per potje instellen" en valt duidelijker op, zodat je het
  niet verwart met de tijdelijke aanpassing voor deze maand erboven.

## 0.7.0

- Je kunt nu je eigen wachtwoord wijzigen, en een andere gebruiker in je
  huishouden kan een vergeten wachtwoord resetten (bij Instellingen →
  Gebruikers).

## 0.6.1

- Fix wit scherm bij het openen van kniep. via het Home Assistant-paneel
  (Ingress). De app gebruikte absolute paden voor zijn eigen bestanden en
  API-aanroepen, die buiten Ingress naar de root van Home Assistant gingen
  in plaats van naar de add-on.

## 0.6.0

- Instellingen heeft nu echt gebruikersbeheer: voeg een gebruiker toe met
  een eigen naam, e-mailadres en wachtwoord (bijv. voor je partner), en
  verwijder een gebruiker weer. Je kunt jezelf of de laatste gebruiker niet
  verwijderen.

## 0.5.0

- Instellingen heeft nu een "Gevarenzone" om je huishouden (en alle
  rekeningen, transacties en budget) volledig te wissen, bijvoorbeeld om een
  testhuishouden op te ruimen. Dit is single-household, dus daarna begin je
  weer bij het aanmaakscherm.

## 0.4.0

- Nieuw huishouden? Je krijgt nu de keuze om een instel-wizard te volgen die
  je door rekeningen, categorieën en budget per potje heen leidt.

## 0.3.0

- Bij een CSV-import kun je nu direct een ontbrekende categorie aanmaken
  vanuit de categorie-keuzelijst, zonder eerst naar Instellingen te gaan.

## 0.2.0

- CSV-import herkent nu zowel komma- als puntkomma-gescheiden ING-exports.

## 0.1.0

- Eerste werkende versie: rekeningen, transacties, budgetten, CSV-import,
  automatische categorisatie, geplande inkomsten/uitgaven, inzicht/rapportage,
  backup & herstel, en installatie als Home Assistant add-on.
