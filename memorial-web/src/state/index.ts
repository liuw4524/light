/**
 * 当前楼层和正在看的纪念。打开纪念馆先进入 1 楼；2 楼存在后才能切过去。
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
