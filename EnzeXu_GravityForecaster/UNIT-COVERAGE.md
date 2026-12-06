# Province-level coverage, country by country

Source: `assets/units-index.json` (Natural Earth admin-1 10m, merged by id) - the same file the
connector quotes to the model. 4501 units across 252 countries; median 11 units
per country. A country with `1` unit behaves exactly like country-level territory: the "province" is the
whole country, so nothing finer can be drawn for it.

| Tier | Units | Countries | What it means |
|---|---|---|---|
| fine | 20+ | 67 | provinces/states are a real second level |
| good | 10-19 | 79 | usable sub-country detail |
| coarse | 5-9 | 48 | a few big regions only |
| very coarse | 2-4 | 20 | barely better than the country itself |
| country-level only | 1 | 38 | **no sub-country precision at all** |

## fine (67)

United Kingdom (232) - Slovenia (192) - Latvia (114) - Uganda (111) - Italy (110) - France (101) - Russia (86) - North Macedonia (84) - Philippines (83) - Turkey (81) - Thailand (77) - Azerbaijan (75) - Malta (68) - Vietnam (63) - Spain (52) - United States of America (51) - Algeria (48) - Japan (47) - Burkina Faso (45) - Hungary (43) - Romania (42) - Moldova (38) - Nigeria (37) - India (36) - Guinea (34) - Colombia (33) - Indonesia (33) - Mexico (33) - Afghanistan (32) - China (32) - Dominican Republic (32) - Iran (30) - Kosovo (30) - The Bahamas (30) - United Republic of Tanzania (30) - Bulgaria (28) - Brazil (27) - Egypt (27) - Malawi (27) - Ireland (26) - Seychelles (26) - Switzerland (26) - Venezuela (26) - Peru (25) - Republic of Serbia (25) - Sri Lanka (25) - Ukraine (25) - Argentina (24) - Cambodia (24) - Ecuador (24) - New Zealand (24) - Tunisia (23) - Cabo Verde (22) - Chad (22) - Guatemala (22) - Libya (22) - Mongolia (22) - Montenegro (21) - Norway (21) - Sweden (21) - Taiwan (21) - Yemen (21) - Bhutan (20) - Croatia (20) - Maldives (20) - Papua New Guinea (20) - Portugal (20)

## good (79)

Ivory Coast (19) - Uruguay (19) - Angola (18) - Finland (18) - Honduras (18) - Hong Kong S.A.R. (18) - Iraq (18) - Paraguay (18) - Burundi (17) - Central African Republic (17) - Nicaragua (17) - South Korea (17) - Chile (16) - Cuba (16) - Germany (16) - Laos (16) - Malaysia (16) - Morocco (16) - Palau (16) - Poland (16) - Sudan (16) - Trinidad and Tobago (16) - Anguilla (15) - Botswana (15) - Estonia (15) - Kazakhstan (15) - Liberia (15) - Mauritius (15) - Syria (15) - Czechia (14) - El Salvador (14) - Greece (14) - Jamaica (14) - Myanmar (14) - Nauru (14) - Nepal (14) - Netherlands (14) - Saint Kitts and Nevis (14) - Senegal (14) - Uzbekistan (14) - Canada (13) - East Timor (13) - Mauritania (13) - Namibia (13) - Saudi Arabia (13) - Somalia (13) - Albania (12) - Benin (12) - Georgia (12) - Jordan (12) - Panama (12) - Republic of the Congo (12) - Aland (11) - Armenia (11) - Barbados (11) - Belgium (11) - Bermuda (11) - Cook Islands (11) - Democratic Republic of the Congo (11) - Ethiopia (11) - Liechtenstein (11) - North Korea (11) - Oman (11) - Saint Lucia (11) - Samoa (11) - Australia (10) - Bosnia and Herzegovina (10) - Cameroon (10) - Dominica (10) - Ghana (10) - Guyana (10) - Haiti (10) - Lesotho (10) - Lithuania (10) - Mozambique (10) - South Sudan (10) - Suriname (10) - Zambia (10) - Zimbabwe (10)

## coarse (48)

Austria (9) - Bolivia (9) - Gabon (9) - Guinea-Bissau (9) - Iceland (9) - Mali (9) - San Marino (9) - Solomon Islands (9) - South Africa (9) - United Arab Emirates (9) - Antigua and Barbuda (8) - Kenya (8) - Kyrgyzstan (8) - Niger (8) - Pakistan (8) - Slovakia (8) - United States Minor Outlying Islands (8) - Andorra (7) - Bangladesh (7) - Belarus (7) - Costa Rica (7) - Equatorial Guinea (7) - Grenada (7) - Qatar (7) - Belize (6) - Djibouti (6) - Eritrea (6) - Gambia (6) - Israel (6) - Kuwait (6) - Lebanon (6) - Madagascar (6) - Saint Vincent and the Grenadines (6) - Turks and Caicos Islands (6) - Vanuatu (6) - American Samoa (5) - Bahrain (5) - Cyprus (5) - Denmark (5) - Fiji (5) - French Polynesia (5) - Greenland (5) - Rwanda (5) - Singapore (5) - Tajikistan (5) - Togo (5) - Tonga (5) - Turkmenistan (5)

## very coarse (20)

Brunei (4) - eSwatini (4) - Federated States of Micronesia (4) - French Southern and Antarctic Lands (4) - Northern Mariana Islands (4) - Sierra Leone (4) - Comoros (3) - Luxembourg (3) - Montserrat (3) - New Caledonia (3) - Saint Helena (3) - United States Virgin Islands (3) - Wallis and Futuna (3) - Antarctica (2) - Indian Ocean Territories (2) - Kiribati (2) - Marshall Islands (2) - Palestine (2) - Saint Pierre and Miquelon (2) - São Tomé and Principe (2)

## country-level only (38)

Akrotiri Sovereign Base Area (1) - Aruba (1) - Ashmore and Cartier Islands (1) - Baykonur Cosmodrome (1) - British Indian Ocean Territory (1) - British Virgin Islands (1) - Caribbean Netherlands (1) - Cayman Islands (1) - Clipperton Island (1) - Coral Sea Islands (1) - Curaçao (1) - Dhekelia Sovereign Base Area (1) - Falkland Islands (1) - Faroe Islands (1) - Gibraltar (1) - Guam (1) - Guernsey (1) - Heard Island and McDonald Islands (1) - Isle of Man (1) - Jersey (1) - Macao S.A.R (1) - Monaco (1) - Niue (1) - Norfolk Island (1) - Northern Cyprus (1) - Pitcairn Islands (1) - Puerto Rico (1) - Saint Barthelemy (1) - Saint Martin (1) - Siachen Glacier (1) - Sint Maarten (1) - Somaliland (1) - South Georgia and the Islands (1) - Spratly Islands (1) - Tuvalu (1) - US Naval Base Guantanamo Bay (1) - Vatican (1) - Western Sahara (1)

## Full table

| Country | Units | Example ids |
|---|---|---|
| United Kingdom | 232 | GB-DRY, GB-STB, GB-FER, GB-DGN |
| Slovenia | 192 | SI-090, SI-078, SI-033, SI-161 |
| Latvia | 114 | LV-084, LV-060, LV-005, LV-064 |
| Uganda | 111 | UG-411, UG-417, UG-404, UG-408 |
| Italy | 110 | IT-AO, IT-VB, IT-VA, IT-CO |
| France | 101 | FR-GF, FR-59, FR-08, FR-02 |
| Russia | 86 | RU-AL, RU-PSK, RU-KDA, RU-KC |
| North Macedonia | 84 | MK-72, MK-78, MK-21, MK-50 |
| Philippines | 83 | PH-SLU, PH-DAV, PH-ZSI, PH-PLW |
| Turkey | 81 | TR-75, TR-08, TR-73, TR-30 |
| Thailand | 77 | TH-32, TH-33, TH-34, TH-27 |
| Azerbaijan | 75 | AZ-QAZ, AZ-AGA, AZ-TOV, AZ-GAD |
| Malta | 68 | MT-21, MT-60, MT-56, MT-48 |
| Vietnam | 63 | VN-28, VN-72, VN-33, VN-30 |
| Spain | 52 | ES-CE, ES-ML, ES-NA, ES-SS |
| United States of America | 51 | US-WA, US-ID, US-MT, US-ND |
| Algeria | 48 | DZ-01, DZ-11, DZ-37, DZ-08 |
| Japan | 47 | JP-46, JP-44, JP-40, JP-41 |
| Burkina Faso | 45 | BF-TAP, BF-KMP, BF-LER, BF-COM |
| Hungary | 43 | HU-SZ, HU-BE, HU-HB, HU-CS |
| Romania | 42 | RO-SM, RO-AR, RO-BH, RO-TM |
| Moldova | 38 | MD-BR, MD-ED, MD-RI, MD-GL |
| Nigeria | 37 | NG-KE, NG-NI, NG-KW, NG-OG |
| India | 36 | IN-LA, IN-AR, IN-SK, IN-WB |
| Guinea | 34 | GN-FA, GN-KD, GN-MM, GN-DB |
| Colombia | 33 | CO-NAR, CO-PUT, CO-CHO, CO-GUA |
| Indonesia | 33 | ID-KI, ID-NT, ID-KB, ID-PA |
| Mexico | 33 | MX-SON, MX-BCN, MX-CHH, MX-COA |
| Afghanistan | 32 | AF-BDS, AF-TAK, AF-KDZ, AF-BAL |
| China | 32 | CN-XJ, CN-XZ, CN-NM, CN-GS |
| Dominican Republic | 32 | DO-15, DO-05, DO-07, DO-10 |
| Iran | 30 | IR-02, IR-01, IR-03, IR-19 |
| Kosovo | 30 | XK-X02~, XK-X01~, XK-X03~, XK-X21~ |
| The Bahamas | 30 | BS-IN, BS-MG, BS-AK, BS-CK |
| United Republic of Tanzania | 30 | TZ-14, TZ-29, TZ-21, TZ-08 |
| Bulgaria | 28 | BG-02, BG-28, BG-26, BG-05 |
| Brazil | 27 | BR-RS, BR-RR, BR-PA, BR-AC |
| Egypt | 27 | EG-SIN, EG-ASN, EG-BA, EG-MT |
| Malawi | 27 | MW-CT, MW-RU, MW-NB, MW-LK |
| Ireland | 26 | IE-DL, IE-LM, IE-CN, IE-MN |
| Seychelles | 26 | SC-X02~, SC-15, SC-13, SC-02 |
| Switzerland | 26 | CH-VS, CH-TI, CH-GR, CH-SH |
| Venezuela | 26 | VE-Y, VE-F, VE-Z, VE-V |
| Peru | 25 | PE-TAC, PE-MDD, PE-LOR, PE-AMA |
| Republic of Serbia | 25 | RS-01, RS-05, RS-03, RS-24 |
| Sri Lanka | 25 | LK-53, LK-45, LK-41, LK-42 |
| Ukraine | 25 | UA-74, UA-07, UA-56, UA-18 |
| Argentina | 24 | AR-E, AR-A, AR-Y, AR-P |
| Cambodia | 24 | KH-16, KH-11, KH-10, KH-3 |
| Ecuador | 24 | EC-E, EC-C, EC-U, EC-D |
| New Zealand | 24 | NZ-X06~, NZ-X05~, NZ-X04~, NZ-CIT |
| Tunisia | 23 | TN-83, TN-82, TN-32, TN-73 |
| Cabo Verde | 22 | CV-BR, CV-CF, CV-MO, CV-SF |
| Chad | 22 | TD-LC, TD-SI, TD-SA, TD-MC |
| Guatemala | 22 | GT-JU, GT-CQ, GT-PE, GT-SM |
| Libya | 22 | LY-GD, LY-NQ, LY-KF, LY-MQ |
| Mongolia | 22 | MN-061, MN-071, MN-043, MN-051 |
| Montenegro | 21 | ME-08, ME-17, ME-03, ME-13 |
| Norway | 21 | NO-19, NO-18, NO-17, NO-16 |
| Sweden | 21 | SE-BD, SE-AC, SE-Z, SE-W |
| Taiwan | 21 | TW-TAO, TW-HSQ, TW-HSZ, TW-MIA |
| Yemen | 21 | YE-HD, YE-MR, YE-SD, YE-HJ |
| Bhutan | 20 | BT-TY, BT-44, BT-33, BT-13 |
| Croatia | 20 | HR-20, HR-10, HR-06, HR-14 |
| Maldives | 20 | MV-01, MV-29, MV-28, MV-27 |
| Papua New Guinea | 20 | PG-SAN, PG-WPD, PG-ESW, PG-MPM |
| Portugal | 20 | PT-07, PT-12, PT-16, PT-05 |
| Ivory Coast | 19 | CI-10, CI-17, CI-06, CI-08 |
| Uruguay | 19 | UY-PA, UY-AR, UY-SA, UY-RV |
| Angola | 18 | AO-CAB, AO-CCU, AO-MOX, AO-NAM |
| Finland | 18 | FI-10, FI-14, FI-05, FI-13 |
| Honduras | 18 | HN-OC, HN-LE, HN-IN, HN-LP |
| Hong Kong S.A.R. | 18 | HK-X16~, HK-X18~, HK-X04~, HK-X01~ |
| Iraq | 18 | IQ-DA, IQ-AR, IQ-BA, IQ-MU |
| Paraguay | 18 | PY-19, PY-15, PY-11, PY-ASU |
| Burundi | 17 | BI-MY, BI-KI, BI-NG, BI-CI |
| Central African Republic | 17 | CF-VK, CF-HK, CF-HM, CF-KG |
| Nicaragua | 17 | NI-SJ, NI-AN, NI-JI, NI-NS |
| South Korea | 17 | KR-42, KR-41, KR-44, KR-28 |
| Chile | 16 | CL-AP, CL-TA, CL-AN, CL-AT |
| Cuba | 16 | CU-14, CU-09, CU-08, CU-11 |
| Germany | 16 | DE-SN, DE-BY, DE-RP, DE-SL |
| Laos | 16 | LA-PH, LA-OU, LA-LM, LA-BK |
| Malaysia | 16 | MY-12, MY-09, MY-02, MY-03 |
| Morocco | 16 | MA-14, MA-15, MA-16, MA-01 |
| Palau | 16 | PW-350, PW-150, PW-227, PW-224 |
| Poland | 16 | PL-SL, PL-MA, PL-PK, PL-DS |
| Sudan | 16 | SD-DE, SD-DS, SD-GD, SD-NB |
| Trinidad and Tobago | 16 | TT-TUP, TT-SJL, TT-DMN, TT-POS |
| Anguilla | 15 | AI-X02~, AI-X10~, AI-X06~, AI-X13~ |
| Botswana | 15 | BW-NW, BW-CE, BW-NE, BW-KL |
| Estonia | 15 | EE-84, EE-67, EE-82, EE-86 |
| Kazakhstan | 15 | KZ-VOS, KZ-ALA, KZ-ZHA, KZ-YUZ |
| Liberia | 15 | LR-CM, LR-X1~, LR-LO, LR-NI |
| Mauritius | 15 | MU-RR, MU-PA, MU-PL, MU-BL |
| Syria | 15 | SY-X01~, SY-HI, SY-TA, SY-RD |
| Czechia | 14 | CZ-US, CZ-LI, CZ-KA, CZ-PL |
| El Salvador | 14 | SV-AH, SV-SA, SV-CH, SV-CA |
| Greece | 14 | GR-C, GR-D, GR-B, GR-A |
| Jamaica | 14 | JM-06, JM-07, JM-08, JM-09 |
| Myanmar | 14 | MM-16, MM-14, MM-11, MM-01 |
| Nauru | 14 | NR-03, NR-09, NR-05, NR-13 |
| Nepal | 14 | NP-KA, NP-MA, NP-SE, NP-DH |
| Netherlands | 14 | NL-GR, NL-DR, NL-OV, NL-GE |
| Saint Kitts and Nevis | 14 | KN-10, KN-07, KN-04, KN-05 |
| Senegal | 14 | SN-KE, SN-TC, SN-KD, SN-SE |
| Uzbekistan | 14 | UZ-FA, UZ-TO, UZ-NG, UZ-AN |
| Canada | 13 | CA-BC, CA-AB, CA-SK, CA-MB |
| East Timor | 13 | TL-OE, TL-BO, TL-CO, TL-AN |
| Mauritania | 13 | MR-11, MR-08, MR-07, MR-05 |
| Namibia | 13 | NA-KA, NA-KU, NA-OS, NA-OW |
| Saudi Arabia | 13 | SA-04, SA-08, SA-12, SA-10 |
| Somalia | 13 | SO-NU, SO-MU, SO-GA, SO-HI |
| Albania | 12 | AL-09, AL-07, AL-06, AL-03 |
| Benin | 12 | BJ-AL, BJ-BO, BJ-PL, BJ-CO |
| Georgia | 12 | GE-AB, GE-SZ, GE-SK, GE-RL |
| Jordan | 12 | JO-IR, JO-MD, JO-KA, JO-AT |
| Panama | 12 | PA-1, PA-4, PA-KY, PA-EM |
| Republic of the Congo | 12 | CG-7, CG-8, CG-14, CG-12 |
| Aland | 11 | AX-X11~, AX-X04~, AX-X12~, AX-X14~ |
| Armenia | 11 | AM-TV, AM-LO, AM-SH, AM-GR |
| Barbados | 11 | BB-06, BB-02, BB-09, BB-07 |
| Belgium | 11 | BE-VWV, BE-WHT, BE-WNA, BE-WLX |
| Bermuda | 11 | BM-HAM, BM-SMI, BM-DEV, BM-PEM |
| Cook Islands | 11 | CK-X03~, CK-X05~, CK-X11~, CK-X04~ |
| Democratic Republic of the Congo | 11 | CD-EQ, CD-BN, CD-KN, CD-BC |
| Ethiopia | 11 | ET-SN, ET-SO, ET-AF, ET-AM |
| Liechtenstein | 11 | LI-09, LI-07, LI-10, LI-01 |
| North Korea | 11 | KP-07, KP-06, KP-09, KP-13 |
| Oman | 11 | OM-MU, OM-BA, OM-BU, OM-ZA |
| Saint Lucia | 11 | LC-06, LC-02, LC-01, LC-10 |
| Samoa | 11 | WS-GE, WS-GI, WS-VS, WS-SA |
| Australia | 10 | AU-WA, AU-NT, AU-SA, AU-QLD |
| Bosnia and Herzegovina | 10 | BA-BIH, BA-X07~, BA-X06~, BA-X02~ |
| Cameroon | 10 | CM-SU, CM-EN, CM-NO, CM-AD |
| Dominica | 10 | DM-09, DM-03, DM-02, DM-05 |
| Ghana | 10 | GH-UE, GH-NP, GH-TV, GH-BA |
| Guyana | 10 | GY-MA, GY-PM, GY-PT, GY-UD |
| Haiti | 10 | HT-NE, HT-CE, HT-OU, HT-SE |
| Lesotho | 10 | LS-J, LS-B, LS-C, LS-H |
| Lithuania | 10 | LT-UT, LT-VL, LT-AL, LT-PN |
| Mozambique | 10 | MZ-L, MZ-P, MZ-A, MZ-T |
| South Sudan | 10 | SS-EE, SS-BW, SS-EW, SS-EC |
| Suriname | 10 | SR-SI, SR-NI, SR-MA, SR-CR |
| Zambia | 10 | ZM-10, ZM-03, ZM-05, ZM-09 |
| Zimbabwe | 10 | ZW-MN, ZW-MS, ZW-MV, ZW-MW |
| Austria | 9 | AT-3, AT-4, AT-1, AT-8 |
| Bolivia | 9 | BO-L, BO-O, BO-P, BO-T |
| Gabon | 9 | GA-9, GA-6, GA-2, GA-7 |
| Guinea-Bissau | 9 | GW-GA, GW-TO, GW-BA, GW-OI |
| Iceland | 9 | IS-7, IS-8, IS-2, IS-0 |
| Mali | 9 | ML-1, ML-6, ML-7, ML-5 |
| San Marino | 9 | SM-09, SM-03, SM-04, SM-08 |
| Solomon Islands | 9 | SB-RB, SB-MK, SB-TE, SB-ML |
| South Africa | 9 | ZA-NC, ZA-NL, ZA-FS, ZA-EC |
| United Arab Emirates | 9 | AE-FU, AE-SH, AE-RK, AE-DU |
| Antigua and Barbuda | 8 | AG-06, AG-08, AG-07, AG-03 |
| Kenya | 8 | KE-700, KE-400, KE-500, KE-300 |
| Kyrgyzstan | 8 | KG-Y, KG-N, KG-O, KG-C |
| Niger | 8 | NE-5, NE-3, NE-2, NE-4 |
| Pakistan | 8 | PK-GB, PK-KP, PK-TA, PK-BA |
| Slovakia | 8 | SK-ZI, SK-PV, SK-KI, SK-BL |
| United States Minor Outlying Islands | 8 | UM-67, UM-86, UM-81, UM-84 |
| Andorra | 7 | AD-05, AD-02, AD-03, AD-04 |
| Bangladesh | 7 | BD-B, BD-G, BD-C, BD-F |
| Belarus | 7 | BY-HO, BY-BR, BY-VI, BY-HR |
| Costa Rica | 7 | CR-A, CR-G, CR-L, CR-P |
| Equatorial Guinea | 7 | GQ-LI, GQ-KN, GQ-CS, GQ-WN |
| Grenada | 7 | GD-03, GD-02, GD-01, GD-06 |
| Qatar | 7 | QA-RA, QA-WA, QA-DA, QA-ZA |
| Belize | 6 | BZ-CY, BZ-OW, BZ-CZL, BZ-TOL |
| Djibouti | 6 | DJ-AS, DJ-AR, DJ-DI, DJ-TA |
| Eritrea | 6 | ER-DK, ER-DU, ER-SK, ER-GB |
| Gambia | 6 | GM-M, GM-N, GM-U, GM-L |
| Israel | 6 | IL-D, IL-Z, IL-HA, IL-M |
| Kuwait | 6 | KW-JA, KW-AH, KW-MU, KW-HA |
| Lebanon | 6 | LB-NA, LB-JA, LB-BI, LB-AS |
| Madagascar | 6 | MG-M, MG-D, MG-A, MG-F |
| Saint Vincent and the Grenadines | 6 | VC-06, VC-02, VC-04, VC-01 |
| Turks and Caicos Islands | 6 | TC-X03~, TC-X04~, TC-X01~, TC-X02~ |
| Vanuatu | 6 | VU-TAE, VU-SEE, VU-MAP, VU-SAM |
| American Samoa | 5 | AS-X05~, AS-X01~, AS-X02~, AS-X03~ |
| Bahrain | 5 | BH-13, BH-17, BH-14, BH-16 |
| Cyprus | 5 | CY-03, CY-04, CY-01, CY-02 |
| Denmark | 5 | DK-83, DK-82, DK-81, DK-85 |
| Fiji | 5 | FJ-E, FJ-W, FJ-C, FJ-N |
| French Polynesia | 5 | PF-X03~, PF-X01~, PF-X02~, PF-X04~ |
| Greenland | 5 | GL-SM, GL-UO, GL-QA, GL-QE |
| Rwanda | 5 | RW-02, RW-05, RW-04, RW-03 |
| Singapore | 5 | SG-05, SG-01, SG-04, SG-02 |
| Tajikistan | 5 | TJ-SU, TJ-X01~, TJ-GB, TJ-KT |
| Togo | 5 | TG-S, TG-K, TG-C, TG-P |
| Tonga | 5 | TO-05, TO-01, TO-04, TO-02 |
| Turkmenistan | 5 | TM-L, TM-M, TM-A, TM-B |
| Brunei | 4 | BN-TE, BN-BM, BN-TU, BN-BE |
| eSwatini | 4 | SZ-LU, SZ-HH, SZ-MA, SZ-SH |
| Federated States of Micronesia | 4 | FM-KSA, FM-PNI, FM-TRK, FM-YAP |
| French Southern and Antarctic Lands | 4 | TF-X03~, TF-X01~, TF-X02~, TF-X1~ |
| Northern Mariana Islands | 4 | MP-X01~, MP-X02~, MP-X03~, MP-X04~ |
| Sierra Leone | 4 | SL-N, SL-E, SL-S, SL-W |
| Comoros | 3 | KM-M, KM-A, KM-G |
| Luxembourg | 3 | LU-D, LU-G, LU-L |
| Montserrat | 3 | MS-P, MS-A, MS-G |
| New Caledonia | 3 | NC-X03~, NC-X02~, NC-X01~ |
| Saint Helena | 3 | SH-TA, SH-HL, SH-AC |
| United States Virgin Islands | 3 | VI-X01~, VI-X03~, VI-X02~ |
| Wallis and Futuna | 3 | WF-SG, WF-AL, WF-UV |
| Antarctica | 2 | AQ-X01~, AQ-X02~ |
| Indian Ocean Territories | 2 | -99-X15~, -99-X14~ |
| Kiribati | 2 | KI-X01~, KI-X02~ |
| Marshall Islands | 2 | MH-L, MH-T |
| Palestine | 2 | PS-GZZ, PS-WBK |
| Saint Pierre and Miquelon | 2 | PM-X01~, PM-X02~ |
| São Tomé and Principe | 2 | ST-S, ST-P |
| Akrotiri Sovereign Base Area | 1 | -99-X17~ |
| Aruba | 1 | AW-X01~ |
| Ashmore and Cartier Islands | 1 | AU-X04~ |
| Baykonur Cosmodrome | 1 | -99-X05~ |
| British Indian Ocean Territory | 1 | IO-X01~ |
| British Virgin Islands | 1 | VG-X01~ |
| Caribbean Netherlands | 1 | NL-BQ1 |
| Cayman Islands | 1 | KY-X01~ |
| Clipperton Island | 1 | -99-X02~ |
| Coral Sea Islands | 1 | -99-X03~ |
| Curaçao | 1 | CW-X01~ |
| Dhekelia Sovereign Base Area | 1 | -99-X16~ |
| Falkland Islands | 1 | FK-X01~ |
| Faroe Islands | 1 | FO-X00~ |
| Gibraltar | 1 | GI-X01~ |
| Guam | 1 | GU-X01~ |
| Guernsey | 1 | GG-X01~ |
| Heard Island and McDonald Islands | 1 | HM-X01~ |
| Isle of Man | 1 | IM-X01~ |
| Jersey | 1 | JE-X01~ |
| Macao S.A.R | 1 | MO-M |
| Monaco | 1 | MC-X01~ |
| Niue | 1 | NU-X01~ |
| Norfolk Island | 1 | NF-X01~ |
| Northern Cyprus | 1 | -99-X04~ |
| Pitcairn Islands | 1 | PN-X01~ |
| Puerto Rico | 1 | US-PR |
| Saint Barthelemy | 1 | BL-X00~ |
| Saint Martin | 1 | MF-X00~ |
| Siachen Glacier | 1 | -99-X06~ |
| Sint Maarten | 1 | NL-SX |
| Somaliland | 1 | -99-X11~ |
| South Georgia and the Islands | 1 | GS-X01~ |
| Spratly Islands | 1 | -99-X08~ |
| Tuvalu | 1 | TV-X01~ |
| US Naval Base Guantanamo Bay | 1 | -99-X13~ |
| Vatican | 1 | VA-X01~ |
| Western Sahara | 1 | EH-X01~ |

## Name differences between this list and the page's basemap

- `Cape Verde` -> `Cabo Verde`
- `Czech Republic` -> `Czechia`
- `Guinea Bissau` -> `Guinea-Bissau`
- `Macau S.A.R` -> `Macao S.A.R`
- `Macedonia` -> `North Macedonia`
- `S. Sudan` -> `South Sudan`
- `Sao Tome and Principe` -> `São Tomé and Principe`
- `Spratly Is.` -> `Spratly Islands`
- `Swaziland` -> `eSwatini`
- `Gaza Strip` -> `Palestine`
- `West Bank` -> `Palestine`
