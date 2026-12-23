// In-game castle names for the trade league. The API has no names.
// From moranmoa/poe2-castle-map (MIT), which matched them with wraeclastatlas.com and exalted.gg.
// index: [name, x, y]. A name is used only while that castle sits at that block.
const NAMES = {
  trade: {
    0: ['Hinekora Hold',-2,12],
    6: ['Khatal Bastion',-12,10],
    7: ['Khatal Keep',7,4],
    8: ['Weylin Bastion',6,1],
    9: ['Tawhoa Keep',6,8],
    12: ['Khatal Palace',-13,12],
    13: ['Valako Stronghold',12,9],
    14: ['Greatwolf Refuge',20,2],
    17: ['Tukohama Acropolis',-16,14],
    18: ['Valako Manor',4,2],
    19: ['Craiceann Acropolis',-17,1],
    20: ['Varashta Manor',-22,2],
    21: ['Rongokurai Keep',-5,10],
    22: ['Greatwolf Keep',10,9],
    26: ['Weylin Stronghold',4,10],
    29: ['Tasalio Manor',17,11],
    35: ['Greatwolf Stronghold',7,15],
    39: ['Rashi Manor',-21,4],
    42: ['Solerai Keep',11,5],
    43: ['Weylin Acropolis',-1,10],
    47: ['Varashta Hold',-16,10],
    48: ['Craiceann Refuge',1,8],
    54: ['Tawhoa Manor',-22,1],
    55: ['Shakari Acropolis',1,10],
    56: ['Rigwald Bastion',-6,9],
    60: ['Shakari Redoubt',-8,10],
    61: ['Kitava Hold',-18,12],
    62: ['Asenath Keep',-6,3],
    65: ['Ngamahu Hold',8,18],
    66: ['Greatwolf Acropolis',-12,6],
    68: ['Greatwolf Fortress',-1,9],
    69: ['Sione Manor',3,19],
    70: ['Kitava Redoubt',-17,5],
    73: ['Gull Keep',-10,9],
    74: ['Lundara Redoubt',5,15],
    77: ['Ngamahu Manor',-1,15],
    80: ['Weylin Refuge',21,4],
    83: ['Hinekora Redoubt',8,15],
    84: ['Hrimnor Garrison',17,13],
    87: ['Tawhoa Redoubt',7,17],
    88: ['Tukohama Palace',10,16],
    89: ['Fenumus Refuge',-12,12],
    93: ['Greatwolf Garrison',9,3],
    94: ['Lani Hua Palace',-20,5],
    97: ['Khatal Redoubt',-18,7],
  },
};

export function castleLabel(league, i, castle) {
  const known = NAMES[league]?.[i];
  return known && castle && known[1] === castle.x && known[2] === castle.y ? known[0] : `Castle ${i}`;
}
