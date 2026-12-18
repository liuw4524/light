/**
 * 当前楼层和正在看的纪念。M2 只展示 1 楼，不预开空层。
 */
export interface VisitorState {
  floor: number
  selectedMemorialId: number | null
}

const visitor: VisitorState = {
  floor: 1,
  selectedMemorialId: null,
}

export function getVisitorState(): VisitorState {
  return {
    floor: visitor.floor,
    selectedMemorialId: visitor.selectedMemorialId,
  }
}

export function setCurrentFloor(floor: number): void {
  visitor.floor = floor
}

export function setSelectedMemorial(id: number | null): void {
  visitor.selectedMemorialId = id
}
