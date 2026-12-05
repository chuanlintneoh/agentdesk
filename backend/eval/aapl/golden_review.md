# Apple 10-K golden set: review sheet

Drafted by Claude; reviewed by you on 2026-12-06, all accepted. For each row: does the passage (between >>> <<<) answer the question, and would you ask it that way?

## a01 (numeric, dev)
**Question:** How many full-time equivalent employees did Apple have?  
**Answer in plain words:** About 166,000  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_46`

```text
ople with a broad range of backgrounds and perspectives can come together to innovate and do the
best work of their lives. The Company is an equal opportunity employer committed to inclusion and to
providing a workplace free of harassment or discrimination. As of September 27, 2025, the Company
had  >>> approximately 166,000 full-time equivalent employees. <<< The Company believes that
compensation should be competitive and equitable, and offers discretionary cash and equity awards to
enable employees to share in the Company’s success. The Company recognize
```

## a02 (numeric, holdout)
**Question:** How many shareholders of record did Apple have in October 2025?  
**Answer in plain words:** 22,429  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_148`

```text
sclosuresNot applicable.Apple Inc. | 2025 Form 10-K | 18PART IIItem 5. Market for Registrant’s
Common Equity, Related Stockholder Matters and Issuer Purchases of Equity SecuritiesThe Company’s
common stock is traded on The Nasdaq Stock Market LLC under the symbol AAPL.HoldersAs of October 17,
2025,  >>> there were 22,429 shareholders of record. <<< Purchases of Equity Securities by the
Issuer and Affiliated PurchasersShare repurchase activity during the three months ended September
27, 2025, was as follows (in millions, except number of shares,
```

## a03 (lookup, dev)
**Question:** On which stock exchange and under what symbol are Apple's shares traded?  
**Answer in plain words:** Nasdaq, AAPL  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_148`

```text
lts for that reporting period could be materially adversely affected.Item 4. Mine Safety
DisclosuresNot applicable.Apple Inc. | 2025 Form 10-K | 18PART IIItem 5. Market for Registrant’s
Common Equity, Related Stockholder Matters and Issuer Purchases of Equity SecuritiesThe Company’s
common stock is  >>> traded on The Nasdaq Stock Market LLC under the symbol AAPL. <<< HoldersAs of
October 17, 2025, there were 22,429 shareholders of record.Purchases of Equity Securities by the
Issuer and Affiliated PurchasersShare repurchase activity during the three months ended Se
```

## a04 (numeric, dev)
**Question:** What quarterly dividend per share was Apple paying at the end of fiscal 2025?  
**Answer in plain words:** 0.26 dollars  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_168`

```text
e within 12 months.Apple Inc. | 2025 Form 10-K | 25Capital Return ProgramIn addition to its
contractual cash requirements, the Company has an authorized share repurchase program. The program
does not obligate the Company to acquire a minimum amount of shares. As of September 27, 2025, the
Company’s  >>> quarterly cash dividend was $0.26 per share. <<<  The Company intends to increase its
dividend on an annual basis, subject to declaration by the Board.In May 2025, the Company announced
a new share repurchase program of up to $100 billion and raised
```

## a05 (numeric, holdout)
**Question:** What were Apple's total net sales in 2025?  
**Answer in plain words:** 416,161 million dollars  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_157`, `corp_aapl_10k_latest_chunk_159`

```text
t sales by reportable segment for 2025, 2024 and 2023 (dollars in
millions):2025Change2024Change2023Americas$178,353 7 %$167,045 3 %$162,560 Europe111,032 10 %101,328
7 %94,294 Greater China64,377 (4)%66,952 (8)%72,559 Japan28,703 15 %25,052 3 %24,257 Rest of Asia
Pacific33,696 10 %30,658 4 %29,615  >>> Total net sales$416,161 6 %$391,035 <<<  2 %$383,285
AmericasAmericas net sales increased during 2025 compared to 2024 primarily due to higher net sales
of iPhone and Services. The weakness in foreign currencies relative to the U.S. dollar
```

## a06 (numeric, dev)
**Question:** How much did Apple's Services business sell in 2025?  
**Answer in plain words:** 109,158 million dollars  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_159`

```text
Services PerformanceThe following table shows net sales by category for 2025, 2024 and 2023 (dollars
in millions):2025Change2024Change2023iPhone$209,586 4 %$201,183 — %$200,583 Mac33,708 12 %29,984 2
%29,357 iPad28,023 5 %26,694 (6)%28,300 Wearables, Home and Accessories35,686 (4)%37,005 (7)%39,845
>>> Services (1)109,158 14 %96,169 <<<  13 %85,200 Total net sales$416,161 6 %$391,035 2 %$383,285
(1)Services net sales include amortization of the deferred value of services bundled in the sales
price of certain products.iPhoneiPhone net
```

## a07 (numeric, holdout)
**Question:** What were iPad sales in 2025?  
**Answer in plain words:** 28,023 million dollars  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_158`, `corp_aapl_10k_latest_chunk_159`

```text
o higher net sales of iPhone, Services and Mac.Apple Inc. | 2025 Form 10-K | 22Products and Services
PerformanceThe following table shows net sales by category for 2025, 2024 and 2023 (dollars in
millions):2025Change2024Change2023iPhone$209,586 4 %$201,183 — %$200,583 Mac33,708 12 %29,984 2
%29,357  >>> iPad28,023 5 %26,694 <<<  (6)%28,300 Wearables, Home and Accessories35,686 (4)%37,005
(7)%39,845 Services (1)109,158 14 %96,169 13 %85,200 Total net sales$416,161 6 %$391,035 2 %$383,285
(1)Services net sales include amortiza
```

## a08 (numeric, dev)
**Question:** What were net sales in Greater China in 2025?  
**Answer in plain words:** 64,377 million dollars  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_157`

```text
adversely affect the Company’s business and results of operations.Segment Operating PerformanceThe
following table shows net sales by reportable segment for 2025, 2024 and 2023 (dollars in
millions):2025Change2024Change2023Americas$178,353 7 %$167,045 3 %$162,560 Europe111,032 10 %101,328
7 %94,294  >>> Greater China64,377 (4)%66,952 <<<  (8)%72,559 Japan28,703 15 %25,052 3 %24,257 Rest
of Asia Pacific33,696 10 %30,658 4 %29,615 Total net sales$416,161 6 %$391,035 2 %$383,285
AmericasAmericas net sales increased during 2025 compared t
```

## a09 (numeric, holdout)
**Question:** How much did Apple spend on research and development in 2025?  
**Answer in plain words:** 34,550 million dollars  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_162`

```text
 I, Item 1A of this Form 10-K under the heading “Risk Factors.” As a result, the Company believes,
in general, gross margins will be subject to volatility and downward pressure.Operating
ExpensesOperating expenses for 2025, 2024 and 2023 were as follows (dollars in
millions):2025Change2024Change2023 >>> Research and development$34,550 10 %$31,370 <<<  5 %$29,915
Percentage of total net sales8%8%8%Selling, general and administrative$27,601 6 %$26,097 5 %$24,932
Percentage of total net sales7%7%7%Total operating expenses$62,151 8 %$57,467 5 %$54,847
```

## a10 (numeric, dev)
**Question:** What share of Apple's sales went through direct versus indirect channels?  
**Answer in plain words:** 40% direct, 60% indirect  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_35`

```text
the same markets through its various service platforms. The Company also employs a variety of
indirect distribution channels, such as third-party cellular network carriers and other resellers,
for the sale of its products and certain of its services. During 2025, the Company’s net sales
through its  >>> direct and indirect distribution channels accounted for 40% and 60% <<< ,
respectively, of total net sales.CompetitionThe markets for the Company’s products and services are
highly competitive and are characterized by aggressive price competition, downward pressure on gro
```

## a11 (numeric, holdout)
**Question:** How large was the fine the European Commission gave Apple in April 2025?  
**Answer in plain words:** 500 million euros  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_142`

```text
 those end users. On June 24, 2024, the Commission announced that it had opened an additional formal
investigation against the Company regarding whether the Company’s new contractual requirements for
third-party app developers and app marketplaces may violate the DMA (“Article 6(4) Investigation”).
>>> On April 23, 2025, the Commission fined the Company €500 million <<<  in the Article 5(4)
Investigation and issued a cease and desist order requiring the Company to remove technical and
commercial restrictions that prevent developers from steering users to alternative
```

## a12 (numeric, dev)
**Question:** How many Apple common shares were outstanding in October 2025?  
**Answer in plain words:** 14,776,353,000  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_24`

```text
f common stock held by executive officers and directors of the Registrant as of such date have been
excluded because such persons may be deemed to be affiliates. This determination of executive
officers and directors as affiliates is not necessarily a conclusive determination for any other
purposes. >>> 14,776,353,000 shares of common stock were issued and outstanding <<<  as of October
17, 2025.DOCUMENTS INCORPORATED BY REFERENCEPortions of the Registrant’s definitive proxy statement
relating to its 2026 annual meeting of shareholders are incorporated by reference int
```

## a13 (lookup, holdout)
**Question:** Who audits Apple, and since when?  
**Answer in plain words:** Ernst & Young, since 2009  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_255`

```text
 in assessing the technical merits of certain of the Company’s tax positions based on our knowledge
of relevant tax laws and experience with related taxing authorities. In addition, we evaluated the
Company’s disclosure in relation to these matters included in Note 7 to the financial statements./s/
>>> Ernst & Young LLPWe have served as the Company’s auditor since 2009. <<< San Jose,
CaliforniaOctober 31, 2025Apple Inc. | 2025 Form 10-K | 50Report of Independent Registered Public
Accounting FirmTo the Shareholders and the Board of Directors of Apple Inc.Opinion on Intern
```

## a14 (lookup, dev)
**Question:** When does Apple's fiscal year end?  
**Answer in plain words:** Last Saturday of September  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_29`, `corp_aapl_10k_latest_chunk_153`, `corp_aapl_10k_latest_chunk_191`

```text
sed herein refers collectively to Apple Inc. and its wholly owned subsidiaries, unless otherwise
stated.PART IItem 1. BusinessCompany BackgroundThe Company designs, manufactures and markets
smartphones, personal computers, tablets, wearables and accessories, and sells a variety of related
services.  >>> The Company’s fiscal year is the 52- or 53-week period that ends on the last Saturday
of September. <<< ProductsiPhoneiPhone® is the Company’s line of smartphones based on its iOS
operating system. The iPhone line includes iPhone 17 Pro, iPhone Air™, iPhone 17, iPhone 16 and
iPhone 16e.MacMac® is the Co
```

## a15 (multi, dev)
**Question:** What method does Apple use to estimate possible losses on its currency derivatives?  
**Answer in plain words:** A value-at-risk model using Monte Carlo simulation  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_178`

```text
 the Company may use derivative instruments, offset exposures, or adjust local currency pricing of
its products and services. However, the Company may choose to not hedge certain foreign currency
exposures for a variety of reasons, including accounting considerations or prohibitive cost.The
Company  >>> applied a value-at-risk (“VAR”) model to its foreign currency derivative positions to
assess the potential impact of fluctuations in exchange rates. The VAR model used a Monte Carlo
simulation. <<<  The VAR is the maximum expected loss in fair value, for a given confidence
interval, to the Company’s foreign currency derivative positions due to adverse movements in rates.
Based on the results of
```

## a16 (lookup, holdout)
**Question:** Why did iPhone sales rise in 2025?  
**Answer in plain words:** Higher sales of Pro models  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_159`

```text
 %26,694 (6)%28,300 Wearables, Home and Accessories35,686 (4)%37,005 (7)%39,845 Services (1)109,158
14 %96,169 13 %85,200 Total net sales$416,161 6 %$391,035 2 %$383,285 (1)Services net sales include
amortization of the deferred value of services bundled in the sales price of certain products.iPhone
>>> iPhone net sales increased during 2025 compared to 2024 due to higher net sales of Pro models.
<<< MacMac net sales increased during 2025 compared to 2024 primarily due to higher net sales of
laptops and desktops.iPadiPad net sales increased during 2025 compared to 2024 primarily due to
higher net
```

## a17 (lookup, dev)
**Question:** What drove the growth in Services sales?  
**Answer in plain words:** Advertising, App Store, cloud services  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_160`

```text
24 primarily due to higher net sales of iPad Air, iPad mini and iPad, partially offset by lower net
sales of iPad Pro.Wearables, Home and AccessoriesWearables, Home and Accessories net sales decreased
during 2025 compared to 2024 primarily due to lower net sales of Accessories and Wearables.Services
>>> Services net sales increased during 2025 compared to 2024 primarily due to higher net sales from
advertising, the App Store and cloud services. <<< Apple Inc. | 2025 Form 10-K | 23Gross
MarginProducts and Services gross margin and gross margin percentage for 2025, 2024 and 2023 were as
follows (dollars in millions):202520242023Gross margin:Produc
```

## a18 (multi, holdout)
**Question:** Why did sales in Greater China fall in 2025?  
**Answer in plain words:** Lower iPhone sales, partly offset by Mac  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_158`

```text
 of iPhone and Services. The weakness in foreign currencies relative to the U.S. dollar had an
unfavorable year-over-year impact on Americas net sales during 2025.EuropeEurope net sales increased
during 2025 compared to 2024 primarily due to higher net sales of Services, iPhone and Mac.Greater
China >>> Greater China net sales decreased during 2025 compared to 2024 primarily due to lower net
sales of iPhone, partially offset by higher net sales of Mac. <<< JapanJapan net sales increased
during 2025 compared to 2024 primarily due to higher net sales of iPhone, Services and iPad.Rest of
Asia PacificRest of Asia Pacific net sales increased during 2025 comp
```

## a19 (multi, dev)
**Question:** Which iPad models sold more in 2025 and which sold less?  
**Answer in plain words:** More: Air, mini, iPad. Less: Pro  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_159`, `corp_aapl_10k_latest_chunk_160`

```text
n products.iPhoneiPhone net sales increased during 2025 compared to 2024 due to higher net sales of
Pro models.MacMac net sales increased during 2025 compared to 2024 primarily due to higher net sales
of laptops and desktops.iPadiPad net sales increased during 2025 compared to 2024 primarily due to
>>> higher net sales of iPad Air, iPad mini and iPad, partially offset by lower net sales of iPad
Pro. <<< Wearables, Home and AccessoriesWearables, Home and Accessories net sales decreased during
2025 compared to 2024 primarily due to lower net sales of Accessories and Wearables.ServicesServices
net sales
```

## a20 (multi, holdout)
**Question:** What helped and what hurt the gross margin on products in 2025?  
**Answer in plain words:** Helped: costs and mix. Hurt: tariffs  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_161`

```text
 follows (dollars in millions):202520242023Gross margin:Products$112,887 $109,633 $108,803
Services82,314 71,050 60,345 Total gross margin$195,201 $180,683 $169,148 Gross margin
percentage:Products36.8%37.2%36.5%Services75.4%73.9%70.8%Total gross margin
percentage46.9%46.2%44.1%Products Gross Margin >>> Products gross margin increased during 2025
compared to 2024 primarily due to favorable costs and a different mix of products, partially offset
by tariff costs. <<< Products gross margin percentage decreased during 2025 compared to 2024
primarily due to a different mix of products and tariff costs, partially offset by other favorable
costs.Services Gross MarginSe
```

## a21 (numeric, holdout)
**Question:** What was Apple's total gross margin percentage over the last three years?  
**Answer in plain words:** 46.9% (2025), 46.2% (2024), 44.1% (2023)  
**Script/file:** aapl_10k_latest.txt  
**Stored chunks containing the passage:** `corp_aapl_10k_latest_chunk_160`, `corp_aapl_10k_latest_chunk_161`

```text
argin and gross margin percentage for 2025, 2024 and 2023 were as follows (dollars in
millions):202520242023Gross margin:Products$112,887 $109,633 $108,803 Services82,314 71,050 60,345
Total gross margin$195,201 $180,683 $169,148 Gross margin
percentage:Products36.8%37.2%36.5%Services75.4%73.9%70.8% >>> Total gross margin
percentage46.9%46.2%44.1% <<< Products Gross MarginProducts gross margin increased during 2025
compared to 2024 primarily due to favorable costs and a different mix of products, partially offset
by tariff costs.Products gross marg
```

## a22 (unanswerable, dev)
**Question:** How many iPhone units did Apple sell in 2025?  
**Expected:** a refusal; the answer is not in these documents.

## a23 (unanswerable, holdout)
**Question:** What was Samsung's revenue in 2025?  
**Expected:** a refusal; the answer is not in these documents.

## a24 (unanswerable, dev)
**Question:** What is the retail price of the iPhone 17 Pro?  
**Expected:** a refusal; the answer is not in these documents.

## a25 (unanswerable, holdout)
**Question:** What sales does Apple forecast for fiscal 2027?  
**Expected:** a refusal; the answer is not in these documents.

## a26 (unanswerable, dev)
**Question:** What was Apple's share price on December 31, 2025?  
**Expected:** a refusal; the answer is not in these documents.

