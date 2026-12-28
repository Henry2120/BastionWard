import { SoldierModelId } from './types';

export interface StudentVariant {
  id: SoldierModelId;
  label: string;
  fileName: string;
}

export interface StudentDefinition {
  id: string;
  name: string;
  defaultVariantId: SoldierModelId;
  variants: StudentVariant[];
}

export interface ExcludedModelEntry {
  fileName: string;
  reason: string;
}

export const CURRENT_RECRUIT_STUDENT_ID = 'hina';
export const CURRENT_RECRUIT_MODEL_ID: SoldierModelId = 'hina__dress';

export const EXCLUDED_MODEL_ASSETS: ExcludedModelEntry[] = [
  {
    "fileName": "AniVerse_Fire_Stage.glb",
    "reason": "Non-student stage/environment prop (no skins or character skeleton)"
  },
  {
    "fileName": "Sainte_Chapelle_Interior.glb",
    "reason": "Non-student interior environment (no skins, 0 animations)"
  },
  {
    "fileName": "Kei (Prototype).glb",
    "reason": "Unrigged prototype NPC test mesh (NP0269_Body_Test, no skins, 0 animations)"
  },
  {
    "fileName": "Material Development Club Member.glb",
    "reason": "Generic NPC mob (NP0036_Mesh, no idle/move/attack/death animations)"
  },
  {
    "fileName": "Mika (Cut-in).glb",
    "reason": "EX skill cut-in rig only (no idle or movement animation)"
  },
  {
    "fileName": "Nagusa (Cut-in).glb",
    "reason": "Static cut-in rig (0 animations)"
  },
  {
    "fileName": "Yuzu (Battle) (Cut-in).glb",
    "reason": "Static cut-in rig (0 animations)"
  },
  {
    "fileName": "Rio (Battle) (Scenario).glb",
    "reason": "Scenario cut-in rig only (no idle or movement animation)"
  }
];

export const STUDENT_ROSTER: StudentDefinition[] = [
  {
    "id": "airi",
    "name": "Airi",
    "defaultVariantId": "airi",
    "variants": [
      {
        "id": "airi",
        "label": "Original",
        "fileName": "Airi.glb"
      },
      {
        "id": "airi__band",
        "label": "Band",
        "fileName": "Airi (Band).glb"
      }
    ]
  },
  {
    "id": "akane",
    "name": "Akane",
    "defaultVariantId": "akane",
    "variants": [
      {
        "id": "akane",
        "label": "Original",
        "fileName": "Akane.glb"
      },
      {
        "id": "akane__bunny_girl",
        "label": "Bunny Girl",
        "fileName": "Akane (Bunny Girl).glb"
      },
      {
        "id": "akane__school_uniform",
        "label": "School Uniform",
        "fileName": "Akane (School Uniform).glb"
      }
    ]
  },
  {
    "id": "akari",
    "name": "Akari",
    "defaultVariantId": "akari",
    "variants": [
      {
        "id": "akari",
        "label": "Original",
        "fileName": "Akari.glb"
      },
      {
        "id": "akari__new_year",
        "label": "New Year",
        "fileName": "Akari (New Year).glb"
      },
      {
        "id": "akari__new_year_shamisen",
        "label": "New Year (Shamisen)",
        "fileName": "Akari_New_Year_Shamisen.glb"
      }
    ]
  },
  {
    "id": "ako",
    "name": "Ako",
    "defaultVariantId": "ako",
    "variants": [
      {
        "id": "ako",
        "label": "Original",
        "fileName": "Ako.glb"
      },
      {
        "id": "ako__dress",
        "label": "Dress",
        "fileName": "Ako (Dress).glb"
      },
      {
        "id": "ako__dress_sax",
        "label": "Dress (Sax)",
        "fileName": "Ako_Dress_Sax.glb"
      }
    ]
  },
  {
    "id": "aoba",
    "name": "Aoba",
    "defaultVariantId": "aoba",
    "variants": [
      {
        "id": "aoba",
        "label": "Original",
        "fileName": "Aoba.glb"
      }
    ]
  },
  {
    "id": "arisu",
    "name": "Arisu",
    "defaultVariantId": "arisu",
    "variants": [
      {
        "id": "arisu",
        "label": "Original",
        "fileName": "Arisu.glb"
      },
      {
        "id": "arisu__battle",
        "label": "Battle",
        "fileName": "Arisu (Battle).glb"
      },
      {
        "id": "arisu__battle_carrier",
        "label": "Battle (Carrier)",
        "fileName": "Arisu (Battle) (Carrier).glb"
      },
      {
        "id": "arisu__battle_scenario",
        "label": "Battle (Scenario)",
        "fileName": "Arisu (Battle) (Scenario).glb"
      },
      {
        "id": "arisu__maid",
        "label": "Maid",
        "fileName": "Arisu (Maid).glb"
      }
    ]
  },
  {
    "id": "aru",
    "name": "Aru",
    "defaultVariantId": "aru",
    "variants": [
      {
        "id": "aru",
        "label": "Original",
        "fileName": "Aru.glb"
      },
      {
        "id": "aru__dress",
        "label": "Dress",
        "fileName": "Aru (Dress).glb"
      },
      {
        "id": "aru__new_year",
        "label": "New Year",
        "fileName": "Aru (New Year).glb"
      }
    ]
  },
  {
    "id": "asuna",
    "name": "Asuna",
    "defaultVariantId": "asuna",
    "variants": [
      {
        "id": "asuna",
        "label": "Original",
        "fileName": "Asuna.glb"
      },
      {
        "id": "asuna__bunny_girl",
        "label": "Bunny Girl",
        "fileName": "Asuna (Bunny Girl).glb"
      },
      {
        "id": "asuna__school_uniform",
        "label": "School Uniform",
        "fileName": "Asuna (School Uniform).glb"
      }
    ]
  },
  {
    "id": "atsuko",
    "name": "Atsuko",
    "defaultVariantId": "atsuko",
    "variants": [
      {
        "id": "atsuko",
        "label": "Original",
        "fileName": "Atsuko.glb"
      },
      {
        "id": "atsuko__swimsuit",
        "label": "Swimsuit",
        "fileName": "Atsuko (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "ayane",
    "name": "Ayane",
    "defaultVariantId": "ayane",
    "variants": [
      {
        "id": "ayane",
        "label": "Original",
        "fileName": "Ayane.glb"
      },
      {
        "id": "ayane__swimsuit",
        "label": "Swimsuit",
        "fileName": "Ayane (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "azusa",
    "name": "Azusa",
    "defaultVariantId": "azusa",
    "variants": [
      {
        "id": "azusa",
        "label": "Original",
        "fileName": "Azusa.glb"
      },
      {
        "id": "azusa__swimsuit",
        "label": "Swimsuit",
        "fileName": "Azusa (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "cherino",
    "name": "Cherino",
    "defaultVariantId": "cherino",
    "variants": [
      {
        "id": "cherino",
        "label": "Original",
        "fileName": "Cherino.glb"
      },
      {
        "id": "cherino__hot_spring",
        "label": "Hot Spring",
        "fileName": "Cherino (Hot Spring).glb"
      }
    ]
  },
  {
    "id": "chiaki",
    "name": "Chiaki",
    "defaultVariantId": "chiaki",
    "variants": [
      {
        "id": "chiaki",
        "label": "Original",
        "fileName": "Chiaki.glb"
      }
    ]
  },
  {
    "id": "chihiro",
    "name": "Chihiro",
    "defaultVariantId": "chihiro",
    "variants": [
      {
        "id": "chihiro",
        "label": "Original",
        "fileName": "Chihiro.glb"
      }
    ]
  },
  {
    "id": "chinatsu",
    "name": "Chinatsu",
    "defaultVariantId": "chinatsu",
    "variants": [
      {
        "id": "chinatsu",
        "label": "Original",
        "fileName": "Chinatsu.glb"
      },
      {
        "id": "chinatsu__hot_spring",
        "label": "Hot Spring",
        "fileName": "Chinatsu (Hot Spring).glb"
      }
    ]
  },
  {
    "id": "chise",
    "name": "Chise",
    "defaultVariantId": "chise",
    "variants": [
      {
        "id": "chise",
        "label": "Original",
        "fileName": "Chise.glb"
      },
      {
        "id": "chise__swimsuit",
        "label": "Swimsuit",
        "fileName": "Chise (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "eimi",
    "name": "Eimi",
    "defaultVariantId": "eimi",
    "variants": [
      {
        "id": "eimi",
        "label": "Original",
        "fileName": "Eimi.glb"
      },
      {
        "id": "eimi__battle",
        "label": "Battle",
        "fileName": "Eimi (Battle).glb"
      },
      {
        "id": "eimi__battle_carrier",
        "label": "Battle (Carrier)",
        "fileName": "Eimi (Battle) (Carrier).glb"
      },
      {
        "id": "eimi__battle_scenario",
        "label": "Battle (Scenario)",
        "fileName": "Eimi (Battle) (Scenario).glb"
      },
      {
        "id": "eimi__swimsuit",
        "label": "Swimsuit",
        "fileName": "Eimi (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "eri",
    "name": "Eri",
    "defaultVariantId": "eri",
    "variants": [
      {
        "id": "eri",
        "label": "Original",
        "fileName": "Eri.glb"
      }
    ]
  },
  {
    "id": "erika",
    "name": "Erika",
    "defaultVariantId": "erika",
    "variants": [
      {
        "id": "erika",
        "label": "Original",
        "fileName": "Erika.glb"
      }
    ]
  },
  {
    "id": "fubuki",
    "name": "Fubuki",
    "defaultVariantId": "fubuki",
    "variants": [
      {
        "id": "fubuki",
        "label": "Original",
        "fileName": "Fubuki.glb"
      },
      {
        "id": "fubuki__swimsuit",
        "label": "Swimsuit",
        "fileName": "Fubuki (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "fuuka",
    "name": "Fuuka",
    "defaultVariantId": "fuuka",
    "variants": [
      {
        "id": "fuuka",
        "label": "Original",
        "fileName": "Fuuka.glb"
      },
      {
        "id": "fuuka__french_horn",
        "label": "French Horn",
        "fileName": "Fuuka_FrenchHorn.glb"
      },
      {
        "id": "fuuka__new_year",
        "label": "New Year",
        "fileName": "Fuuka (New Year).glb"
      }
    ]
  },
  {
    "id": "fuyu",
    "name": "Fuyu",
    "defaultVariantId": "fuyu",
    "variants": [
      {
        "id": "fuyu",
        "label": "Original",
        "fileName": "Fuyu.glb"
      }
    ]
  },
  {
    "id": "hanae",
    "name": "Hanae",
    "defaultVariantId": "hanae",
    "variants": [
      {
        "id": "hanae",
        "label": "Original",
        "fileName": "Hanae.glb"
      },
      {
        "id": "hanae__christmas",
        "label": "Christmas",
        "fileName": "Hanae (Christmas).glb"
      }
    ]
  },
  {
    "id": "hanako",
    "name": "Hanako",
    "defaultVariantId": "hanako",
    "variants": [
      {
        "id": "hanako",
        "label": "Original",
        "fileName": "Hanako.glb"
      },
      {
        "id": "hanako__swimsuit",
        "label": "Swimsuit",
        "fileName": "Hanako (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "hare",
    "name": "Hare",
    "defaultVariantId": "hare",
    "variants": [
      {
        "id": "hare",
        "label": "Original",
        "fileName": "Hare.glb"
      },
      {
        "id": "hare__camping",
        "label": "Camping",
        "fileName": "Hare (Camping).glb"
      }
    ]
  },
  {
    "id": "haruka",
    "name": "Haruka",
    "defaultVariantId": "haruka",
    "variants": [
      {
        "id": "haruka",
        "label": "Original",
        "fileName": "Haruka.glb"
      },
      {
        "id": "haruka__dress",
        "label": "Dress",
        "fileName": "Haruka (Dress).glb"
      },
      {
        "id": "haruka__new_year",
        "label": "New Year",
        "fileName": "Haruka (New Year).glb"
      }
    ]
  },
  {
    "id": "haruna",
    "name": "Haruna",
    "defaultVariantId": "haruna",
    "variants": [
      {
        "id": "haruna",
        "label": "Original",
        "fileName": "Haruna.glb"
      },
      {
        "id": "haruna__new_year",
        "label": "New Year",
        "fileName": "Haruna (New Year).glb"
      },
      {
        "id": "haruna__sportswear",
        "label": "Sportswear",
        "fileName": "Haruna (Sportswear).glb"
      }
    ]
  },
  {
    "id": "hasumi",
    "name": "Hasumi",
    "defaultVariantId": "hasumi",
    "variants": [
      {
        "id": "hasumi",
        "label": "Original",
        "fileName": "Hasumi.glb"
      },
      {
        "id": "hasumi__sportswear",
        "label": "Sportswear",
        "fileName": "Hasumi (Sportswear).glb"
      },
      {
        "id": "hasumi__swimsuit",
        "label": "Swimsuit",
        "fileName": "Hasumi (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "hatsune_miku",
    "name": "Hatsune Miku",
    "defaultVariantId": "hatsune_miku",
    "variants": [
      {
        "id": "hatsune_miku",
        "label": "Original",
        "fileName": "Hatsune Miku.glb"
      }
    ]
  },
  {
    "id": "hibiki",
    "name": "Hibiki",
    "defaultVariantId": "hibiki",
    "variants": [
      {
        "id": "hibiki",
        "label": "Original",
        "fileName": "Hibiki.glb"
      },
      {
        "id": "hibiki__cheerleader",
        "label": "Cheerleader",
        "fileName": "Hibiki (Cheerleader).glb"
      }
    ]
  },
  {
    "id": "hifumi",
    "name": "Hifumi",
    "defaultVariantId": "hifumi",
    "variants": [
      {
        "id": "hifumi",
        "label": "Original",
        "fileName": "Hifumi.glb"
      },
      {
        "id": "hifumi__swimsuit",
        "label": "Swimsuit",
        "fileName": "Hifumi (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "hikari",
    "name": "Hikari",
    "defaultVariantId": "hikari",
    "variants": [
      {
        "id": "hikari",
        "label": "Original",
        "fileName": "Hikari.glb"
      }
    ]
  },
  {
    "id": "himari",
    "name": "Himari",
    "defaultVariantId": "himari",
    "variants": [
      {
        "id": "himari",
        "label": "Original",
        "fileName": "Himari.glb"
      },
      {
        "id": "himari__battle",
        "label": "Battle",
        "fileName": "Himari (Battle).glb"
      }
    ]
  },
  {
    "id": "hina",
    "name": "Hina",
    "defaultVariantId": "hina",
    "variants": [
      {
        "id": "hina",
        "label": "Original",
        "fileName": "Hina.glb"
      },
      {
        "id": "hina__dress",
        "label": "Dress",
        "fileName": "Hina (Dress).glb"
      },
      {
        "id": "hina__dress_piano",
        "label": "Dress (Piano)",
        "fileName": "Hina_Dress_with_Piano.glb"
      },
      {
        "id": "hina__swimsuit",
        "label": "Swimsuit",
        "fileName": "Hina (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "hinata",
    "name": "Hinata",
    "defaultVariantId": "hinata",
    "variants": [
      {
        "id": "hinata",
        "label": "Original",
        "fileName": "Hinata.glb"
      },
      {
        "id": "hinata__grand_piano",
        "label": "Grand Piano",
        "fileName": "Hinata_Grand_Piano_Exs_Grand_Piano.glb"
      },
      {
        "id": "hinata__swimsuit",
        "label": "Swimsuit",
        "fileName": "Hinata (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "hiyori",
    "name": "Hiyori",
    "defaultVariantId": "hiyori",
    "variants": [
      {
        "id": "hiyori",
        "label": "Original",
        "fileName": "Hiyori.glb"
      },
      {
        "id": "hiyori__swimsuit",
        "label": "Swimsuit",
        "fileName": "Hiyori (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "hoshino",
    "name": "Hoshino",
    "defaultVariantId": "hoshino",
    "variants": [
      {
        "id": "hoshino",
        "label": "Original",
        "fileName": "Hoshino.glb"
      },
      {
        "id": "hoshino__battle",
        "label": "Battle",
        "fileName": "Hoshino (Battle).glb"
      },
      {
        "id": "hoshino__swimsuit",
        "label": "Swimsuit",
        "fileName": "Hoshino (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "ibuki",
    "name": "Ibuki",
    "defaultVariantId": "ibuki",
    "variants": [
      {
        "id": "ibuki",
        "label": "Original",
        "fileName": "Ibuki.glb"
      }
    ]
  },
  {
    "id": "ichika",
    "name": "Ichika",
    "defaultVariantId": "ichika",
    "variants": [
      {
        "id": "ichika",
        "label": "Original",
        "fileName": "Ichika.glb"
      },
      {
        "id": "ichika__swimsuit",
        "label": "Swimsuit",
        "fileName": "Ichika (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "iori",
    "name": "Iori",
    "defaultVariantId": "iori",
    "variants": [
      {
        "id": "iori",
        "label": "Original",
        "fileName": "Iori.glb"
      },
      {
        "id": "iori__swimsuit",
        "label": "Swimsuit",
        "fileName": "Iori (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "iroha",
    "name": "Iroha",
    "defaultVariantId": "iroha",
    "variants": [
      {
        "id": "iroha",
        "label": "Original",
        "fileName": "Iroha.glb"
      }
    ]
  },
  {
    "id": "izumi",
    "name": "Izumi",
    "defaultVariantId": "izumi",
    "variants": [
      {
        "id": "izumi",
        "label": "Original",
        "fileName": "Izumi.glb"
      },
      {
        "id": "izumi__new_year",
        "label": "New Year",
        "fileName": "Izumi (New Year).glb"
      },
      {
        "id": "izumi__swimsuit",
        "label": "Swimsuit",
        "fileName": "Izumi (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "izuna",
    "name": "Izuna",
    "defaultVariantId": "izuna",
    "variants": [
      {
        "id": "izuna",
        "label": "Original",
        "fileName": "Izuna.glb"
      },
      {
        "id": "izuna__swimsuit",
        "label": "Swimsuit",
        "fileName": "Izuna (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "junko",
    "name": "Junko",
    "defaultVariantId": "junko",
    "variants": [
      {
        "id": "junko",
        "label": "Original",
        "fileName": "Junko.glb"
      },
      {
        "id": "junko__new_year",
        "label": "New Year",
        "fileName": "Junko (New Year).glb"
      }
    ]
  },
  {
    "id": "juri",
    "name": "Juri",
    "defaultVariantId": "juri",
    "variants": [
      {
        "id": "juri",
        "label": "Original",
        "fileName": "Juri.glb"
      },
      {
        "id": "juri__part_timer",
        "label": "Part-Timer",
        "fileName": "Juri (Part-Timer).glb"
      }
    ]
  },
  {
    "id": "kaede",
    "name": "Kaede",
    "defaultVariantId": "kaede",
    "variants": [
      {
        "id": "kaede",
        "label": "Original",
        "fileName": "Kaede.glb"
      }
    ]
  },
  {
    "id": "kaho",
    "name": "Kaho",
    "defaultVariantId": "kaho",
    "variants": [
      {
        "id": "kaho",
        "label": "Original",
        "fileName": "Kaho.glb"
      }
    ]
  },
  {
    "id": "kanna",
    "name": "Kanna",
    "defaultVariantId": "kanna",
    "variants": [
      {
        "id": "kanna",
        "label": "Original",
        "fileName": "Kanna.glb"
      },
      {
        "id": "kanna__swimsuit",
        "label": "Swimsuit",
        "fileName": "Kanna (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "kanoe",
    "name": "Kanoe",
    "defaultVariantId": "kanoe",
    "variants": [
      {
        "id": "kanoe",
        "label": "Original",
        "fileName": "Kanoe.glb"
      }
    ]
  },
  {
    "id": "karin",
    "name": "Karin",
    "defaultVariantId": "karin",
    "variants": [
      {
        "id": "karin",
        "label": "Original",
        "fileName": "Karin.glb"
      },
      {
        "id": "karin__bunny_girl",
        "label": "Bunny Girl",
        "fileName": "Karin (Bunny Girl).glb"
      },
      {
        "id": "karin__school_uniform",
        "label": "School Uniform",
        "fileName": "Karin (School Uniform).glb"
      }
    ]
  },
  {
    "id": "kasumi",
    "name": "Kasumi",
    "defaultVariantId": "kasumi",
    "variants": [
      {
        "id": "kasumi",
        "label": "Original",
        "fileName": "Kasumi.glb"
      }
    ]
  },
  {
    "id": "kayoko",
    "name": "Kayoko",
    "defaultVariantId": "kayoko",
    "variants": [
      {
        "id": "kayoko",
        "label": "Original",
        "fileName": "Kayoko.glb"
      },
      {
        "id": "kayoko__dress",
        "label": "Dress",
        "fileName": "Kayoko (Dress).glb"
      },
      {
        "id": "kayoko__new_year",
        "label": "New Year",
        "fileName": "Kayoko (New Year).glb"
      }
    ]
  },
  {
    "id": "kazusa",
    "name": "Kazusa",
    "defaultVariantId": "kazusa",
    "variants": [
      {
        "id": "kazusa",
        "label": "Original",
        "fileName": "Kazusa.glb"
      },
      {
        "id": "kazusa__band",
        "label": "Band",
        "fileName": "Kazusa (Band).glb"
      }
    ]
  },
  {
    "id": "kei",
    "name": "Kei",
    "defaultVariantId": "kei",
    "variants": [
      {
        "id": "kei",
        "label": "Original",
        "fileName": "Kei.glb"
      },
      {
        "id": "kei__carrier",
        "label": "Carrier",
        "fileName": "Kei (Carrier).glb"
      },
      {
        "id": "kei__carrier_2",
        "label": "Carrier 2",
        "fileName": "Kei (Carrier 2).glb"
      },
      {
        "id": "kei__scenario_1",
        "label": "Scenario 1",
        "fileName": "Kei (Scenario 1).glb"
      },
      {
        "id": "kei__scenario_2",
        "label": "Scenario 2",
        "fileName": "Kei (Scenario 2).glb"
      }
    ]
  },
  {
    "id": "kikyou",
    "name": "Kikyou",
    "defaultVariantId": "kikyou",
    "variants": [
      {
        "id": "kikyou",
        "label": "Original",
        "fileName": "Kikyou.glb"
      },
      {
        "id": "kikyou__swimsuit",
        "label": "Swimsuit",
        "fileName": "Kikyou (Swimsuit).glb"
      },
      {
        "id": "kikyou__swimsuit_special",
        "label": "Swimsuit (Special)",
        "fileName": "Kikyou (Swimsuit) (Special).glb"
      }
    ]
  },
  {
    "id": "kirara",
    "name": "Kirara",
    "defaultVariantId": "kirara",
    "variants": [
      {
        "id": "kirara",
        "label": "Original",
        "fileName": "Kirara.glb"
      }
    ]
  },
  {
    "id": "kirino",
    "name": "Kirino",
    "defaultVariantId": "kirino",
    "variants": [
      {
        "id": "kirino",
        "label": "Original",
        "fileName": "Kirino.glb"
      },
      {
        "id": "kirino__swimsuit",
        "label": "Swimsuit",
        "fileName": "Kirino (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "kisaki",
    "name": "Kisaki",
    "defaultVariantId": "kisaki",
    "variants": [
      {
        "id": "kisaki",
        "label": "Original",
        "fileName": "Kisaki.glb"
      },
      {
        "id": "kisaki__erhu",
        "label": "Erhu",
        "fileName": "Kisaki_Erhu_Exs_Erhu.glb"
      },
      {
        "id": "kisaki__swimsuit",
        "label": "Swimsuit",
        "fileName": "Kisaki (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "koharu",
    "name": "Koharu",
    "defaultVariantId": "koharu",
    "variants": [
      {
        "id": "koharu",
        "label": "Original",
        "fileName": "Koharu.glb"
      },
      {
        "id": "koharu__swimsuit",
        "label": "Swimsuit",
        "fileName": "Koharu (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "kokona",
    "name": "Kokona",
    "defaultVariantId": "kokona",
    "variants": [
      {
        "id": "kokona",
        "label": "Original",
        "fileName": "Kokona.glb"
      }
    ]
  },
  {
    "id": "konoka",
    "name": "Konoka",
    "defaultVariantId": "konoka",
    "variants": [
      {
        "id": "konoka",
        "label": "Original",
        "fileName": "Konoka.glb"
      }
    ]
  },
  {
    "id": "kotama",
    "name": "Kotama",
    "defaultVariantId": "kotama",
    "variants": [
      {
        "id": "kotama",
        "label": "Original",
        "fileName": "Kotama.glb"
      },
      {
        "id": "kotama__camping",
        "label": "Camping",
        "fileName": "Kotama (Camping).glb"
      }
    ]
  },
  {
    "id": "kotori",
    "name": "Kotori",
    "defaultVariantId": "kotori",
    "variants": [
      {
        "id": "kotori",
        "label": "Original",
        "fileName": "Kotori.glb"
      },
      {
        "id": "kotori__cheerleader",
        "label": "Cheerleader",
        "fileName": "Kotori (Cheerleader).glb"
      }
    ]
  },
  {
    "id": "koyuki",
    "name": "Koyuki",
    "defaultVariantId": "koyuki",
    "variants": [
      {
        "id": "koyuki",
        "label": "Original",
        "fileName": "Koyuki.glb"
      },
      {
        "id": "koyuki__pajama",
        "label": "Pajama",
        "fileName": "Koyuki (Pajama).glb"
      }
    ]
  },
  {
    "id": "kurumi",
    "name": "Kurumi",
    "defaultVariantId": "kurumi",
    "variants": [
      {
        "id": "kurumi",
        "label": "Original",
        "fileName": "Kurumi.glb"
      }
    ]
  },
  {
    "id": "maki",
    "name": "Maki",
    "defaultVariantId": "maki",
    "variants": [
      {
        "id": "maki",
        "label": "Original",
        "fileName": "Maki.glb"
      },
      {
        "id": "maki__camping",
        "label": "Camping",
        "fileName": "Maki (Camping).glb"
      },
      {
        "id": "maki__camping_flute",
        "label": "Camping (Flute)",
        "fileName": "Maki_Camping_Flute.glb"
      }
    ]
  },
  {
    "id": "makoto",
    "name": "Makoto",
    "defaultVariantId": "makoto",
    "variants": [
      {
        "id": "makoto",
        "label": "Original",
        "fileName": "Makoto.glb"
      }
    ]
  },
  {
    "id": "mari",
    "name": "Mari",
    "defaultVariantId": "mari",
    "variants": [
      {
        "id": "mari",
        "label": "Original",
        "fileName": "Mari.glb"
      },
      {
        "id": "mari__idol",
        "label": "Idol",
        "fileName": "Mari (Idol).glb"
      },
      {
        "id": "mari__sportswear",
        "label": "Sportswear",
        "fileName": "Mari (Sportswear).glb"
      }
    ]
  },
  {
    "id": "marina",
    "name": "Marina",
    "defaultVariantId": "marina",
    "variants": [
      {
        "id": "marina",
        "label": "Original",
        "fileName": "Marina.glb"
      },
      {
        "id": "marina__qipao",
        "label": "Qipao",
        "fileName": "Marina (Qipao).glb"
      }
    ]
  },
  {
    "id": "mashiro",
    "name": "Mashiro",
    "defaultVariantId": "mashiro",
    "variants": [
      {
        "id": "mashiro",
        "label": "Original",
        "fileName": "Mashiro.glb"
      },
      {
        "id": "mashiro__swimsuit",
        "label": "Swimsuit",
        "fileName": "Mashiro (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "megu",
    "name": "Megu",
    "defaultVariantId": "megu",
    "variants": [
      {
        "id": "megu",
        "label": "Original",
        "fileName": "Megu.glb"
      }
    ]
  },
  {
    "id": "meru",
    "name": "Meru",
    "defaultVariantId": "meru",
    "variants": [
      {
        "id": "meru",
        "label": "Original",
        "fileName": "Meru.glb"
      }
    ]
  },
  {
    "id": "michiru",
    "name": "Michiru",
    "defaultVariantId": "michiru",
    "variants": [
      {
        "id": "michiru",
        "label": "Original",
        "fileName": "Michiru.glb"
      },
      {
        "id": "michiru__dress",
        "label": "Dress",
        "fileName": "Michiru (Dress).glb"
      }
    ]
  },
  {
    "id": "midori",
    "name": "Midori",
    "defaultVariantId": "midori",
    "variants": [
      {
        "id": "midori",
        "label": "Original",
        "fileName": "Midori.glb"
      },
      {
        "id": "midori__battle",
        "label": "Battle",
        "fileName": "Midori (Battle).glb"
      },
      {
        "id": "midori__maid",
        "label": "Maid",
        "fileName": "Midori (Maid).glb"
      }
    ]
  },
  {
    "id": "mika",
    "name": "Mika",
    "defaultVariantId": "mika",
    "variants": [
      {
        "id": "mika",
        "label": "Original",
        "fileName": "Mika.glb"
      },
      {
        "id": "mika__swimsuit",
        "label": "Swimsuit",
        "fileName": "Mika (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "mimori",
    "name": "Mimori",
    "defaultVariantId": "mimori",
    "variants": [
      {
        "id": "mimori",
        "label": "Original",
        "fileName": "Mimori.glb"
      },
      {
        "id": "mimori__swimsuit",
        "label": "Swimsuit",
        "fileName": "Mimori (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "mina",
    "name": "Mina",
    "defaultVariantId": "mina",
    "variants": [
      {
        "id": "mina",
        "label": "Original",
        "fileName": "Mina.glb"
      }
    ]
  },
  {
    "id": "mine",
    "name": "Mine",
    "defaultVariantId": "mine",
    "variants": [
      {
        "id": "mine",
        "label": "Original",
        "fileName": "Mine.glb"
      },
      {
        "id": "mine__idol",
        "label": "Idol",
        "fileName": "Mine (Idol).glb"
      }
    ]
  },
  {
    "id": "minori",
    "name": "Minori",
    "defaultVariantId": "minori",
    "variants": [
      {
        "id": "minori",
        "label": "Original",
        "fileName": "Minori.glb"
      }
    ]
  },
  {
    "id": "misaka_mikoto",
    "name": "Misaka Mikoto",
    "defaultVariantId": "misaka_mikoto",
    "variants": [
      {
        "id": "misaka_mikoto",
        "label": "Original",
        "fileName": "Misaka Mikoto.glb"
      }
    ]
  },
  {
    "id": "misaki",
    "name": "Misaki",
    "defaultVariantId": "misaki",
    "variants": [
      {
        "id": "misaki",
        "label": "Original",
        "fileName": "Misaki.glb"
      },
      {
        "id": "misaki__swimsuit",
        "label": "Swimsuit",
        "fileName": "Misaki (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "miyako",
    "name": "Miyako",
    "defaultVariantId": "miyako",
    "variants": [
      {
        "id": "miyako",
        "label": "Original",
        "fileName": "Miyako.glb"
      },
      {
        "id": "miyako__swimsuit",
        "label": "Swimsuit",
        "fileName": "Miyako (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "miyo",
    "name": "Miyo",
    "defaultVariantId": "miyo",
    "variants": [
      {
        "id": "miyo",
        "label": "Original",
        "fileName": "Miyo.glb"
      }
    ]
  },
  {
    "id": "miyu",
    "name": "Miyu",
    "defaultVariantId": "miyu",
    "variants": [
      {
        "id": "miyu",
        "label": "Original",
        "fileName": "Miyu.glb"
      },
      {
        "id": "miyu__swimsuit",
        "label": "Swimsuit",
        "fileName": "Miyu (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "moe",
    "name": "Moe",
    "defaultVariantId": "moe",
    "variants": [
      {
        "id": "moe",
        "label": "Original",
        "fileName": "Moe.glb"
      },
      {
        "id": "moe__swimsuit",
        "label": "Swimsuit",
        "fileName": "Moe (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "momiji",
    "name": "Momiji",
    "defaultVariantId": "momiji",
    "variants": [
      {
        "id": "momiji",
        "label": "Original",
        "fileName": "Momiji.glb"
      }
    ]
  },
  {
    "id": "momoi",
    "name": "Momoi",
    "defaultVariantId": "momoi",
    "variants": [
      {
        "id": "momoi",
        "label": "Original",
        "fileName": "Momoi.glb"
      },
      {
        "id": "momoi__battle",
        "label": "Battle",
        "fileName": "Momoi (Battle).glb"
      },
      {
        "id": "momoi__maid",
        "label": "Maid",
        "fileName": "Momoi (Maid).glb"
      }
    ]
  },
  {
    "id": "mutsuki",
    "name": "Mutsuki",
    "defaultVariantId": "mutsuki",
    "variants": [
      {
        "id": "mutsuki",
        "label": "Original",
        "fileName": "Mutsuki.glb"
      },
      {
        "id": "mutsuki__dress",
        "label": "Dress",
        "fileName": "Mutsuki (Dress).glb"
      },
      {
        "id": "mutsuki__new_year",
        "label": "New Year",
        "fileName": "Mutsuki (New Year).glb"
      }
    ]
  },
  {
    "id": "nagisa",
    "name": "Nagisa",
    "defaultVariantId": "nagisa",
    "variants": [
      {
        "id": "nagisa",
        "label": "Original",
        "fileName": "Nagisa.glb"
      },
      {
        "id": "nagisa__swimsuit",
        "label": "Swimsuit",
        "fileName": "Nagisa (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "nagusa",
    "name": "Nagusa",
    "defaultVariantId": "nagusa",
    "variants": [
      {
        "id": "nagusa",
        "label": "Original",
        "fileName": "Nagusa.glb"
      },
      {
        "id": "nagusa__swimsuit",
        "label": "Swimsuit",
        "fileName": "Nagusa (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "natsu",
    "name": "Natsu",
    "defaultVariantId": "natsu",
    "variants": [
      {
        "id": "natsu",
        "label": "Original",
        "fileName": "Natsu.glb"
      },
      {
        "id": "natsu__band",
        "label": "Band",
        "fileName": "Natsu (Band).glb"
      },
      {
        "id": "natsu__band_no_weapon",
        "label": "Band (No Weapon)",
        "fileName": "Natsu (Band) (No Weapon).glb"
      }
    ]
  },
  {
    "id": "neru",
    "name": "Neru",
    "defaultVariantId": "neru",
    "variants": [
      {
        "id": "neru",
        "label": "Original",
        "fileName": "Neru.glb"
      },
      {
        "id": "neru__bunny_girl",
        "label": "Bunny Girl",
        "fileName": "Neru (Bunny Girl).glb"
      },
      {
        "id": "neru__school_uniform",
        "label": "School Uniform",
        "fileName": "Neru (School Uniform).glb"
      }
    ]
  },
  {
    "id": "niko",
    "name": "Niko",
    "defaultVariantId": "niko",
    "variants": [
      {
        "id": "niko",
        "label": "Original",
        "fileName": "Niko.glb"
      }
    ]
  },
  {
    "id": "niya",
    "name": "Niya",
    "defaultVariantId": "niya",
    "variants": [
      {
        "id": "niya",
        "label": "Original",
        "fileName": "Niya.glb"
      }
    ]
  },
  {
    "id": "noa",
    "name": "Noa",
    "defaultVariantId": "noa",
    "variants": [
      {
        "id": "noa",
        "label": "Original",
        "fileName": "Noa.glb"
      },
      {
        "id": "noa__pajama",
        "label": "Pajama",
        "fileName": "Noa (Pajama).glb"
      }
    ]
  },
  {
    "id": "nodoka",
    "name": "Nodoka",
    "defaultVariantId": "nodoka",
    "variants": [
      {
        "id": "nodoka",
        "label": "Original",
        "fileName": "Nodoka.glb"
      },
      {
        "id": "nodoka__hot_spring",
        "label": "Hot Spring",
        "fileName": "Nodoka (Hot Spring).glb"
      },
      {
        "id": "nodoka__trumpet",
        "label": "Trumpet",
        "fileName": "Nodoka_Trumpet.glb"
      }
    ]
  },
  {
    "id": "nonomi",
    "name": "Nonomi",
    "defaultVariantId": "nonomi",
    "variants": [
      {
        "id": "nonomi",
        "label": "Original",
        "fileName": "Nonomi.glb"
      },
      {
        "id": "nonomi__swimsuit",
        "label": "Swimsuit",
        "fileName": "Nonomi (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "nozomi",
    "name": "Nozomi",
    "defaultVariantId": "nozomi",
    "variants": [
      {
        "id": "nozomi",
        "label": "Original",
        "fileName": "Nozomi.glb"
      }
    ]
  },
  {
    "id": "otogi",
    "name": "Otogi",
    "defaultVariantId": "otogi",
    "variants": [
      {
        "id": "otogi",
        "label": "Original",
        "fileName": "Otogi.glb"
      }
    ]
  },
  {
    "id": "pina",
    "name": "Pina",
    "defaultVariantId": "pina",
    "variants": [
      {
        "id": "pina",
        "label": "Original",
        "fileName": "Pina.glb"
      },
      {
        "id": "pina__guide",
        "label": "Guide",
        "fileName": "Pina (Guide).glb"
      }
    ]
  },
  {
    "id": "rabu",
    "name": "Rabu",
    "defaultVariantId": "rabu",
    "variants": [
      {
        "id": "rabu",
        "label": "Original",
        "fileName": "Rabu.glb"
      }
    ]
  },
  {
    "id": "rei",
    "name": "Rei",
    "defaultVariantId": "rei",
    "variants": [
      {
        "id": "rei",
        "label": "Original",
        "fileName": "Rei.glb"
      }
    ]
  },
  {
    "id": "reijo",
    "name": "Reijo",
    "defaultVariantId": "reijo",
    "variants": [
      {
        "id": "reijo",
        "label": "Original",
        "fileName": "Reijo.glb"
      }
    ]
  },
  {
    "id": "reisa",
    "name": "Reisa",
    "defaultVariantId": "reisa",
    "variants": [
      {
        "id": "reisa",
        "label": "Original",
        "fileName": "Reisa.glb"
      },
      {
        "id": "reisa__magical",
        "label": "Magical",
        "fileName": "Reisa (Magical).glb"
      },
      {
        "id": "reisa__magical_special",
        "label": "Magical (Special)",
        "fileName": "Reisa (Magical) (Special).glb"
      }
    ]
  },
  {
    "id": "rena",
    "name": "Rena",
    "defaultVariantId": "rena",
    "variants": [
      {
        "id": "rena",
        "label": "Original",
        "fileName": "Rena.glb"
      }
    ]
  },
  {
    "id": "renge",
    "name": "Renge",
    "defaultVariantId": "renge",
    "variants": [
      {
        "id": "renge",
        "label": "Original",
        "fileName": "Renge.glb"
      },
      {
        "id": "renge__swimsuit",
        "label": "Swimsuit",
        "fileName": "Renge (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "rio",
    "name": "Rio",
    "defaultVariantId": "rio",
    "variants": [
      {
        "id": "rio",
        "label": "Original",
        "fileName": "Rio.glb"
      },
      {
        "id": "rio__battle",
        "label": "Battle",
        "fileName": "Rio (Battle).glb"
      }
    ]
  },
  {
    "id": "ritsu",
    "name": "Ritsu",
    "defaultVariantId": "ritsu",
    "variants": [
      {
        "id": "ritsu",
        "label": "Original",
        "fileName": "Ritsu.glb"
      }
    ]
  },
  {
    "id": "rumi",
    "name": "Rumi",
    "defaultVariantId": "rumi",
    "variants": [
      {
        "id": "rumi",
        "label": "Original",
        "fileName": "Rumi.glb"
      }
    ]
  },
  {
    "id": "saki",
    "name": "Saki",
    "defaultVariantId": "saki",
    "variants": [
      {
        "id": "saki",
        "label": "Original",
        "fileName": "Saki.glb"
      },
      {
        "id": "saki__swimsuit",
        "label": "Swimsuit",
        "fileName": "Saki (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "sakurako",
    "name": "Sakurako",
    "defaultVariantId": "sakurako",
    "variants": [
      {
        "id": "sakurako",
        "label": "Original",
        "fileName": "Sakurako.glb"
      },
      {
        "id": "sakurako__idol",
        "label": "Idol",
        "fileName": "Sakurako (Idol).glb"
      }
    ]
  },
  {
    "id": "saori",
    "name": "Saori",
    "defaultVariantId": "saori",
    "variants": [
      {
        "id": "saori",
        "label": "Original",
        "fileName": "Saori.glb"
      },
      {
        "id": "saori__dress",
        "label": "Dress",
        "fileName": "Saori (Dress).glb"
      },
      {
        "id": "saori__dress_cafe",
        "label": "Dress (Cafe)",
        "fileName": "Saori (Dress) (Cafe).glb"
      },
      {
        "id": "saori__dress_harp",
        "label": "Dress (Harp)",
        "fileName": "Saori_Dress_Harp_Exs_Harp (1).glb"
      },
      {
        "id": "saori__swimsuit",
        "label": "Swimsuit",
        "fileName": "Saori (Swimsuit).glb"
      },
      {
        "id": "saori__synthesizer",
        "label": "Synthesizer",
        "fileName": "Saori_Synthesizer_Exs_Synthesizer.glb"
      }
    ]
  },
  {
    "id": "saten_ruiko",
    "name": "Saten Ruiko",
    "defaultVariantId": "saten_ruiko",
    "variants": [
      {
        "id": "saten_ruiko",
        "label": "Original",
        "fileName": "Saten Ruiko.glb"
      }
    ]
  },
  {
    "id": "satsuki",
    "name": "Satsuki",
    "defaultVariantId": "satsuki",
    "variants": [
      {
        "id": "satsuki",
        "label": "Original",
        "fileName": "Satsuki.glb"
      }
    ]
  },
  {
    "id": "saya",
    "name": "Saya",
    "defaultVariantId": "saya",
    "variants": [
      {
        "id": "saya",
        "label": "Original",
        "fileName": "Saya.glb"
      },
      {
        "id": "saya__casual",
        "label": "Casual",
        "fileName": "Saya (Casual).glb"
      }
    ]
  },
  {
    "id": "seia",
    "name": "Seia",
    "defaultVariantId": "seia",
    "variants": [
      {
        "id": "seia",
        "label": "Original",
        "fileName": "Seia.glb"
      },
      {
        "id": "seia__swimsuit",
        "label": "Swimsuit",
        "fileName": "Seia (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "sena",
    "name": "Sena",
    "defaultVariantId": "sena",
    "variants": [
      {
        "id": "sena",
        "label": "Original",
        "fileName": "Sena.glb"
      },
      {
        "id": "sena__casual",
        "label": "Casual",
        "fileName": "Sena (Casual).glb"
      }
    ]
  },
  {
    "id": "serika",
    "name": "Serika",
    "defaultVariantId": "serika",
    "variants": [
      {
        "id": "serika",
        "label": "Original",
        "fileName": "Serika.glb"
      },
      {
        "id": "serika__new_year",
        "label": "New Year",
        "fileName": "Serika (New Year).glb"
      },
      {
        "id": "serika__swimsuit",
        "label": "Swimsuit",
        "fileName": "Serika (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "serina",
    "name": "Serina",
    "defaultVariantId": "serina",
    "variants": [
      {
        "id": "serina",
        "label": "Original",
        "fileName": "Serina.glb"
      },
      {
        "id": "serina__christmas",
        "label": "Christmas",
        "fileName": "Serina (Christmas).glb"
      }
    ]
  },
  {
    "id": "shigure",
    "name": "Shigure",
    "defaultVariantId": "shigure",
    "variants": [
      {
        "id": "shigure",
        "label": "Original",
        "fileName": "Shigure.glb"
      },
      {
        "id": "shigure__hot_spring",
        "label": "Hot Spring",
        "fileName": "Shigure (Hot Spring).glb"
      }
    ]
  },
  {
    "id": "shimiko",
    "name": "Shimiko",
    "defaultVariantId": "shimiko",
    "variants": [
      {
        "id": "shimiko",
        "label": "Original",
        "fileName": "Shimiko.glb"
      }
    ]
  },
  {
    "id": "shiroko",
    "name": "Shiroko",
    "defaultVariantId": "shiroko",
    "variants": [
      {
        "id": "shiroko",
        "label": "Original",
        "fileName": "Shiroko.glb"
      },
      {
        "id": "shiroko__riding",
        "label": "Riding",
        "fileName": "Shiroko (Riding).glb"
      },
      {
        "id": "shiroko__swimsuit",
        "label": "Swimsuit",
        "fileName": "Shiroko (Swimsuit).glb"
      },
      {
        "id": "shiroko__violin",
        "label": "Violin",
        "fileName": "Shiroko_Violin.glb"
      }
    ]
  },
  {
    "id": "shiroko_terror",
    "name": "Shiroko＊Terror",
    "defaultVariantId": "shiroko_terror",
    "variants": [
      {
        "id": "shiroko_terror",
        "label": "Original",
        "fileName": "Shiroko＊Terror.glb"
      },
      {
        "id": "shiroko_terror__violin",
        "label": "Violin",
        "fileName": "Shiroko_Terror_Violin.glb"
      }
    ]
  },
  {
    "id": "shizuko",
    "name": "Shizuko",
    "defaultVariantId": "shizuko",
    "variants": [
      {
        "id": "shizuko",
        "label": "Original",
        "fileName": "Shizuko.glb"
      },
      {
        "id": "shizuko__swimsuit",
        "label": "Swimsuit",
        "fileName": "Shizuko (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "shokuhou_misaki",
    "name": "Shokuhou Misaki",
    "defaultVariantId": "shokuhou_misaki",
    "variants": [
      {
        "id": "shokuhou_misaki",
        "label": "Original",
        "fileName": "Shokuhou Misaki.glb"
      }
    ]
  },
  {
    "id": "shun",
    "name": "Shun",
    "defaultVariantId": "shun",
    "variants": [
      {
        "id": "shun",
        "label": "Original",
        "fileName": "Shun.glb"
      },
      {
        "id": "shun__kid",
        "label": "Kid",
        "fileName": "Shun (Kid).glb"
      },
      {
        "id": "shun__swimsuit_1",
        "label": "Swimsuit (1)",
        "fileName": "Shun (Swimsuit) (1).glb"
      },
      {
        "id": "shun__swimsuit_2",
        "label": "Swimsuit (2)",
        "fileName": "Shun (Swimsuit) (2).glb"
      }
    ]
  },
  {
    "id": "subaru",
    "name": "Subaru",
    "defaultVariantId": "subaru",
    "variants": [
      {
        "id": "subaru",
        "label": "Original",
        "fileName": "Subaru.glb"
      }
    ]
  },
  {
    "id": "sumire",
    "name": "Sumire",
    "defaultVariantId": "sumire",
    "variants": [
      {
        "id": "sumire",
        "label": "Original",
        "fileName": "Sumire.glb"
      },
      {
        "id": "sumire__part_timer",
        "label": "Part-Timer",
        "fileName": "Sumire (Part-Timer).glb"
      }
    ]
  },
  {
    "id": "suzumi",
    "name": "Suzumi",
    "defaultVariantId": "suzumi",
    "variants": [
      {
        "id": "suzumi",
        "label": "Original",
        "fileName": "Suzumi.glb"
      },
      {
        "id": "suzumi__magical",
        "label": "Magical",
        "fileName": "Suzumi (Magical).glb"
      }
    ]
  },
  {
    "id": "takane",
    "name": "Takane",
    "defaultVariantId": "takane",
    "variants": [
      {
        "id": "takane",
        "label": "Original",
        "fileName": "Takane.glb"
      }
    ]
  },
  {
    "id": "toki",
    "name": "Toki",
    "defaultVariantId": "toki",
    "variants": [
      {
        "id": "toki",
        "label": "Original",
        "fileName": "Toki.glb"
      },
      {
        "id": "toki__battle",
        "label": "Battle",
        "fileName": "Toki (Battle).glb"
      },
      {
        "id": "toki__battle_scenario",
        "label": "Battle (Scenario)",
        "fileName": "Toki (Battle) (Scenario).glb"
      },
      {
        "id": "toki__bunny_girl",
        "label": "Bunny Girl",
        "fileName": "Toki (Bunny Girl).glb"
      },
      {
        "id": "toki__cafe",
        "label": "Cafe",
        "fileName": "Toki (Cafe).glb"
      }
    ]
  },
  {
    "id": "tomoe",
    "name": "Tomoe",
    "defaultVariantId": "tomoe",
    "variants": [
      {
        "id": "tomoe",
        "label": "Original",
        "fileName": "Tomoe.glb"
      },
      {
        "id": "tomoe__qipao",
        "label": "Qipao",
        "fileName": "Tomoe (Qipao).glb"
      }
    ]
  },
  {
    "id": "tsubaki",
    "name": "Tsubaki",
    "defaultVariantId": "tsubaki",
    "variants": [
      {
        "id": "tsubaki",
        "label": "Original",
        "fileName": "Tsubaki.glb"
      },
      {
        "id": "tsubaki__guide",
        "label": "Guide",
        "fileName": "Tsubaki (Guide).glb"
      }
    ]
  },
  {
    "id": "tsukuyo",
    "name": "Tsukuyo",
    "defaultVariantId": "tsukuyo",
    "variants": [
      {
        "id": "tsukuyo",
        "label": "Original",
        "fileName": "Tsukuyo.glb"
      },
      {
        "id": "tsukuyo__dress",
        "label": "Dress",
        "fileName": "Tsukuyo (Dress).glb"
      }
    ]
  },
  {
    "id": "tsurugi",
    "name": "Tsurugi",
    "defaultVariantId": "tsurugi",
    "variants": [
      {
        "id": "tsurugi",
        "label": "Original",
        "fileName": "Tsurugi.glb"
      },
      {
        "id": "tsurugi__swimsuit",
        "label": "Swimsuit",
        "fileName": "Tsurugi (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "ui",
    "name": "Ui",
    "defaultVariantId": "ui",
    "variants": [
      {
        "id": "ui",
        "label": "Original",
        "fileName": "Ui.glb"
      },
      {
        "id": "ui__swimsuit",
        "label": "Swimsuit",
        "fileName": "Ui (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "umika",
    "name": "Umika",
    "defaultVariantId": "umika",
    "variants": [
      {
        "id": "umika",
        "label": "Original",
        "fileName": "Umika.glb"
      }
    ]
  },
  {
    "id": "utaha",
    "name": "Utaha",
    "defaultVariantId": "utaha",
    "variants": [
      {
        "id": "utaha",
        "label": "Original",
        "fileName": "Utaha.glb"
      },
      {
        "id": "utaha__cheerleader",
        "label": "Cheerleader",
        "fileName": "Utaha (Cheerleader).glb"
      }
    ]
  },
  {
    "id": "wakamo",
    "name": "Wakamo",
    "defaultVariantId": "wakamo",
    "variants": [
      {
        "id": "wakamo",
        "label": "Original",
        "fileName": "Wakamo.glb"
      },
      {
        "id": "wakamo__swimsuit",
        "label": "Swimsuit",
        "fileName": "Wakamo (Swimsuit).glb"
      },
      {
        "id": "wakamo__swimsuit_vibraphone",
        "label": "Swimsuit (Vibraphone)",
        "fileName": "Wakamo_Swimsuit_Vibraphone.glb"
      },
      {
        "id": "wakamo__swimsuit_vibraphone_mask_on",
        "label": "Swimsuit (Vibraphone, Mask On)",
        "fileName": "Wakamo_Swimsuit_Vibraphone_Mask_On.glb"
      }
    ]
  },
  {
    "id": "yakumo",
    "name": "Yakumo",
    "defaultVariantId": "yakumo",
    "variants": [
      {
        "id": "yakumo",
        "label": "Original",
        "fileName": "Yakumo.glb"
      }
    ]
  },
  {
    "id": "yoshimi",
    "name": "Yoshimi",
    "defaultVariantId": "yoshimi",
    "variants": [
      {
        "id": "yoshimi",
        "label": "Original",
        "fileName": "Yoshimi.glb"
      },
      {
        "id": "yoshimi__band",
        "label": "Band",
        "fileName": "Yoshimi (Band).glb"
      }
    ]
  },
  {
    "id": "yukari",
    "name": "Yukari",
    "defaultVariantId": "yukari",
    "variants": [
      {
        "id": "yukari",
        "label": "Original",
        "fileName": "Yukari.glb"
      },
      {
        "id": "yukari__swimsuit",
        "label": "Swimsuit",
        "fileName": "Yukari (Swimsuit).glb"
      }
    ]
  },
  {
    "id": "yuuka",
    "name": "Yuuka",
    "defaultVariantId": "yuuka",
    "variants": [
      {
        "id": "yuuka",
        "label": "Original",
        "fileName": "Yuuka.glb"
      },
      {
        "id": "yuuka__handpan",
        "label": "Handpan",
        "fileName": "Yuuka_Handpan_Exs_Handpan.glb"
      },
      {
        "id": "yuuka__pajama",
        "label": "Pajama",
        "fileName": "Yuuka (Pajama).glb"
      },
      {
        "id": "yuuka__sportswear",
        "label": "Sportswear",
        "fileName": "Yuuka (Sportswear).glb"
      }
    ]
  },
  {
    "id": "yuzu",
    "name": "Yuzu",
    "defaultVariantId": "yuzu",
    "variants": [
      {
        "id": "yuzu",
        "label": "Original",
        "fileName": "Yuzu.glb"
      },
      {
        "id": "yuzu__battle",
        "label": "Battle",
        "fileName": "Yuzu (Battle).glb"
      },
      {
        "id": "yuzu__battle_carrier",
        "label": "Battle (Carrier)",
        "fileName": "Yuzu (Battle) (Carrier).glb"
      },
      {
        "id": "yuzu__cello",
        "label": "Cello",
        "fileName": "Yuzu_Cello.glb"
      },
      {
        "id": "yuzu__maid",
        "label": "Maid",
        "fileName": "Yuzu (Maid).glb"
      }
    ]
  }
];

const STUDENT_BY_ID = new Map<string, StudentDefinition>(
  STUDENT_ROSTER.map((student) => [student.id, student]),
);

const VARIANT_LOOKUP = new Map<
  SoldierModelId,
  { student: StudentDefinition; variant: StudentVariant }
>();

for (const student of STUDENT_ROSTER) {
  for (const variant of student.variants) {
    VARIANT_LOOKUP.set(variant.id, { student, variant });
  }
}

export function getStudentById(studentId: string): StudentDefinition | undefined {
  return STUDENT_BY_ID.get(studentId);
}

export function getStudentVariant(
  modelId: SoldierModelId,
): { student: StudentDefinition; variant: StudentVariant } | undefined {
  return VARIANT_LOOKUP.get(modelId);
}

const currentRecruit = VARIANT_LOOKUP.get(CURRENT_RECRUIT_MODEL_ID);
export const CURRENT_RECRUITABLE_STUDENTS: StudentDefinition[] = currentRecruit
  ? [{
      ...currentRecruit.student,
      defaultVariantId: currentRecruit.variant.id,
      variants: [currentRecruit.variant],
    }]
  : [];

export function getModelUrl(fileName: string): string {
  return `/models/${encodeURIComponent(fileName)}`;
}

export function formatSoldierDisplayName(modelId: SoldierModelId): string {
  const found = VARIANT_LOOKUP.get(modelId);
  if (!found) return modelId;
  if (found.variant.label === 'Original') {
    return found.student.name;
  }
  return `${found.student.name} (${found.variant.label})`;
}
